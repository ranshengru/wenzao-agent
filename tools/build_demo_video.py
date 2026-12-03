#!/usr/bin/env python3
"""Build a short, narrated demo video from a JSON scene plan and real screenshots."""

from __future__ import annotations

import argparse
import hashlib
import json
import math
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
from typing import Any

from PIL import Image, ImageDraw, ImageFont


WIDTH, HEIGHT, FPS = 1920, 1080, 24
FONT_PATH = Path("/System/Library/Fonts/STHeiti Medium.ttc")
VOICE = "Tingting (中文（中国大陆）)"
SAY_RATE = "195"
FIXED_NOTICE = "实际运行截图整理 · 等待过程省略 · 非连续录屏"
BG = (246, 245, 239)
PANEL = (255, 254, 250)
INK = (37, 52, 42)
SOFT = (93, 111, 96)
GREEN = (49, 91, 67)
LINE = (221, 225, 214)


class DemoError(RuntimeError):
    pass


def get_ffmpeg() -> str:
    try:
        import imageio_ffmpeg  # type: ignore[import-not-found]

        path = imageio_ffmpeg.get_ffmpeg_exe()
        if path and Path(path).is_file():
            return path
    except (ImportError, RuntimeError, OSError):
        pass
    path = shutil.which("ffmpeg")
    if path:
        return path
    raise DemoError("找不到 ffmpeg。请先在 submission/.build/video-tools 安装 imageio-ffmpeg，或将 ffmpeg 加入 PATH。")


def read_plan(path: Path) -> dict[str, Any]:
    try:
        plan = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        raise DemoError(f"无法读取演示计划：{exc}") from exc
    if not isinstance(plan, dict):
        raise DemoError("演示计划顶层必须是 JSON 对象。")
    scenes = plan.get("scenes")
    if not isinstance(scenes, list) or not scenes:
        raise DemoError("演示计划需要至少一个 scenes 场景。")
    for index, scene in enumerate(scenes, 1):
        if not isinstance(scene, dict):
            raise DemoError(f"第 {index} 个场景必须是对象。")
        if not isinstance(scene.get("narration"), str) or not scene["narration"].strip():
            raise DemoError(f"第 {index} 个场景缺少旁白 narration。")
        duration = scene.get("duration")
        if not isinstance(duration, (int, float)) or not math.isfinite(duration) or duration <= 0:
            raise DemoError(f"第 {index} 个场景 duration 必须是大于零的秒数。")
        bullets = scene.get("bullets", [])
        if not isinstance(bullets, list):
            raise DemoError(f"第 {index} 个场景 bullets 必须是数组。")
        if len(bullets) > 3:
            raise DemoError(f"第 {index} 个场景最多只能有三条说明。")
    return plan


def resolve_input(value: Any, plan_path: Path) -> Path | None:
    if value is None or value == "":
        return None
    if not isinstance(value, str):
        raise DemoError("audio 和 image 路径必须是字符串或空值。")
    path = Path(value).expanduser()
    if not path.is_absolute():
        path = plan_path.parent / path
    path = path.resolve()
    if not path.is_file():
        raise DemoError(f"输入文件不存在：{path.name}")
    return path


def run_checked(command: list[str], *, message: str, cwd: Path | None = None) -> subprocess.CompletedProcess[str]:
    result = subprocess.run(command, cwd=cwd, text=True, capture_output=True, check=False)
    if result.returncode != 0:
        detail = (result.stderr or result.stdout or "").strip().splitlines()
        tail = "\n".join(detail[-5:])
        raise DemoError(f"{message}\n{tail}" if tail else message)
    return result


def make_tts(text: str, output: Path) -> None:
    say = shutil.which("say")
    if not say:
        raise DemoError("缺少 macOS say，无法为未提供音频的场景生成本地旁白。")
    run_checked(
        [say, "-v", VOICE, "-r", SAY_RATE, "-o", str(output), text],
        message=f"本地语音生成失败（{VOICE}）。请确认系统已安装该中文语音。",
    )


def probe_duration(ffmpeg: str, audio: Path) -> float:
    result = subprocess.run(
        [ffmpeg, "-hide_banner", "-i", str(audio), "-f", "null", "-"],
        text=True,
        capture_output=True,
        check=False,
    )
    output = result.stderr + "\n" + result.stdout
    match = re.search(r"Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)", output)
    if not match:
        raise DemoError(f"ffmpeg 无法识别音频时长：{audio.name}")
    hours, minutes, seconds = match.groups()
    return int(hours) * 3600 + int(minutes) * 60 + float(seconds)


def load_font(size: int) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    try:
        return ImageFont.truetype(str(FONT_PATH), size=size, index=0)
    except OSError as exc:
        raise DemoError(f"找不到中文字体：{FONT_PATH}") from exc


def wrap_text(draw: ImageDraw.ImageDraw, text: str, font: ImageFont.ImageFont, max_width: int) -> list[str]:
    """Wrap Chinese and Latin text against actual font metrics."""
    lines: list[str] = []
    for paragraph in str(text).splitlines() or [""]:
        if not paragraph:
            lines.append("")
            continue
        current = ""
        for char in paragraph:
            candidate = current + char
            if current and draw.textlength(candidate, font=font) > max_width:
                lines.append(current.rstrip())
                current = char.lstrip()
            else:
                current = candidate
        lines.append(current.rstrip())
    return lines


def draw_wrapped(
    draw: ImageDraw.ImageDraw,
    text: str,
    xy: tuple[int, int],
    font: ImageFont.ImageFont,
    fill: tuple[int, int, int],
    max_width: int,
    line_gap: int,
    max_lines: int | None = None,
) -> int:
    x, y = xy
    lines = wrap_text(draw, text, font, max_width)
    if max_lines is not None and len(lines) > max_lines:
        lines = lines[:max_lines]
        if lines:
            line = lines[-1]
            while line and draw.textlength(line + "…", font=font) > max_width:
                line = line[:-1]
            lines[-1] = line + "…"
    line_height = draw.textbbox((0, 0), "纹A", font=font)[3] - draw.textbbox((0, 0), "纹A", font=font)[1]
    for line in lines:
        draw.text((x, y), line, font=font, fill=fill)
        y += line_height + line_gap
    return y


def make_base_frame(plan: dict[str, Any], scene: dict[str, Any], index: int, total: int, image_path: Path | None) -> Image.Image:
    image = Image.new("RGB", (WIDTH, HEIGHT), BG)
    draw = ImageDraw.Draw(image)
    draw.rounded_rectangle((40, 36, WIDTH - 40, HEIGHT - 16), radius=22, fill=PANEL, outline=LINE, width=2)
    project_title = str(plan.get("title", "纹造智作")).strip() or "纹造智作"
    draw_wrapped(draw, project_title, (77, 57), load_font(23), GREEN, 720, 2, max_lines=1)
    team = str(plan.get("team", "")).strip()
    if team:
        draw_wrapped(draw, team, (WIDTH - 80 - 460, 62), load_font(20), SOFT, 460, 2, max_lines=1)
    draw.line((77, 101, WIDTH - 77, 101), fill=LINE, width=2)

    title_font = load_font(42)
    body_font = load_font(26)
    small_font = load_font(18)
    left_x, left_width = 78, 475
    y = 140
    scene_title = str(scene.get("title", f"第 {index} 场"))
    y = draw_wrapped(draw, scene_title, (left_x, y), title_font, INK, left_width, 10, max_lines=3) + 27
    draw.text((left_x, y), f"场景 {index:02d}  /  {total:02d}", font=small_font, fill=GREEN)
    y += 48
    bullets = scene.get("bullets", [])
    for bullet in bullets[:3]:
        draw.ellipse((left_x, y + 12, left_x + 12, y + 24), fill=GREEN)
        end_y = draw_wrapped(draw, str(bullet), (left_x + 26, y), body_font, INK, left_width - 32, 10, max_lines=3)
        y = max(y + 42, end_y + 21)

    box = (600, 112, 1880, 942)
    draw.rounded_rectangle(box, radius=12, fill=(247, 247, 242), outline=LINE, width=2)
    if image_path is not None:
        try:
            with Image.open(image_path) as source:
                screenshot = source.convert("RGB")
        except OSError as exc:
            raise DemoError(f"无法读取截图：{image_path.name}") from exc
        max_w, max_h = box[2] - box[0], box[3] - box[1]
        ratio = min(max_w / screenshot.width, max_h / screenshot.height)
        fitted = screenshot.resize((max(1, round(screenshot.width * ratio)), max(1, round(screenshot.height * ratio))), Image.Resampling.LANCZOS)
        px = box[0] + (max_w - fitted.width) // 2
        py = box[1] + (max_h - fitted.height) // 2
        image.paste(fitted, (px, py))
    else:
        placeholder_title = str(scene.get("title", "演示场景"))
        font = load_font(48)
        lines = wrap_text(draw, placeholder_title, font, 1040)
        line_h = 66
        y0 = box[1] + ((box[3] - box[1]) - len(lines) * line_h) // 2
        for line in lines:
            draw.text((box[0] + 72, y0), line, font=font, fill=GREEN)
            y0 += line_h
    draw.rounded_rectangle((76, 1023, WIDTH - 76, 1057), radius=8, fill=(236, 239, 230))
    requested_notice = str(plan.get("notice", "")).strip()
    if FIXED_NOTICE in requested_notice:
        notice = FIXED_NOTICE
    elif requested_notice:
        notice = f"{requested_notice} · {FIXED_NOTICE}"
    else:
        notice = FIXED_NOTICE
    notice_font = load_font(14)
    max_notice_width = WIDTH - 210
    while draw.textlength(notice, font=notice_font) > max_notice_width and notice_font.size > 11:
        notice_font = load_font(notice_font.size - 1)
    if draw.textlength(notice, font=notice_font) > max_notice_width and FIXED_NOTICE not in requested_notice:
        prefix = requested_notice
        while prefix and draw.textlength(f"{prefix}… · {FIXED_NOTICE}", font=notice_font) > max_notice_width:
            prefix = prefix[:-1]
        notice = f"{prefix}… · {FIXED_NOTICE}" if prefix else FIXED_NOTICE
    notice_width = draw.textlength(notice, font=notice_font)
    draw.text(((WIDTH - notice_width) / 2, 1030), notice, font=notice_font, fill=(83, 102, 86))
    return image


def split_sentences(text: str) -> list[str]:
    sentences = [part.strip() for part in re.split(r"(?<=[。！？!?；;])\s*", text.strip()) if part.strip()]
    if not sentences:
        return [text.strip()]
    result: list[str] = []
    for sentence in sentences:
        while len(sentence) > 48:
            cut = 38
            result.append(sentence[:cut])
            sentence = sentence[cut:]
        if sentence:
            result.append(sentence)
    return result


def time_srt(seconds: float) -> str:
    millis = max(0, round(seconds * 1000))
    hours, millis = divmod(millis, 3_600_000)
    minutes, millis = divmod(millis, 60_000)
    whole_seconds, millis = divmod(millis, 1000)
    return f"{hours:02d}:{minutes:02d}:{whole_seconds:02d},{millis:03d}"


def cue_intervals(sentences: list[str], duration: float) -> list[tuple[float, float, str]]:
    weights = [max(1, len(sentence)) for sentence in sentences]
    total = sum(weights)
    intervals: list[tuple[float, float, str]] = []
    start = 0.0
    for index, (sentence, weight) in enumerate(zip(sentences, weights)):
        end = duration if index == len(sentences) - 1 else start + duration * weight / total
        intervals.append((start, end, sentence))
        start = end
    return intervals


def caption_frame(base: Image.Image, text: str) -> Image.Image:
    image = base.copy()
    draw = ImageDraw.Draw(image)
    box = (160, 946, WIDTH - 160, 1018)
    draw.rounded_rectangle(box, radius=12, fill=(34, 58, 43))
    font = load_font(25)
    lines = wrap_text(draw, text, font, box[2] - box[0] - 56)
    if len(lines) > 2:
        lines = lines[:2]
        line = lines[-1]
        while line and draw.textlength(line + "…", font=font) > box[2] - box[0] - 56:
            line = line[:-1]
        lines[-1] = line + "…"
    line_height = 31
    y = box[1] + (box[3] - box[1] - len(lines) * line_height) // 2
    for line in lines:
        width = draw.textlength(line, font=font)
        draw.text(((WIDTH - width) / 2, y), line, font=font, fill=(255, 255, 248))
        y += line_height
    return image


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as source:
        for chunk in iter(lambda: source.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def build_scene(
    ffmpeg: str,
    scene_dir: Path,
    base: Image.Image,
    scene: dict[str, Any],
    audio: Path,
    duration: float,
    global_offset: float,
    srt_cues: list[str],
) -> Path:
    sentences = split_sentences(scene["narration"].strip())
    intervals = cue_intervals(sentences, duration)
    manifest = scene_dir / "frames.ffconcat"
    with manifest.open("w", encoding="utf-8") as output:
        output.write("ffconcat version 1.0\n")
        for frame_index, (start, end, sentence) in enumerate(intervals):
            frame_path = scene_dir / f"caption-{frame_index:03d}.png"
            caption_frame(base, sentence).save(frame_path, format="PNG", optimize=True)
            output.write(f"file '{frame_path.name}'\n")
            output.write(f"duration {max(0.01, end - start):.6f}\n")
            srt_cues.append(
                f"{len(srt_cues) + 1}\n{time_srt(global_offset + start)} --> {time_srt(global_offset + end)}\n{sentence}\n"
            )
        if intervals:
            output.write(f"file '{(scene_dir / f'caption-{len(intervals) - 1:03d}.png').name}'\n")

    segment = scene_dir / "scene.mp4"
    run_checked(
        [
            ffmpeg, "-hide_banner", "-loglevel", "error", "-y",
            "-f", "concat", "-safe", "0", "-i", str(manifest),
            "-i", str(audio),
            "-vf", f"fps={FPS},format=yuv420p",
            "-af", "apad",
            "-t", f"{duration:.3f}",
            "-c:v", "libx264", "-preset", "medium", "-crf", "20",
            "-c:a", "aac", "-b:a", "192k", "-ar", "48000",
            "-r", str(FPS), "-fps_mode", "cfr",
            str(segment),
        ],
        message=f"场景 {scene.get('id', '')} 编码失败。",
        cwd=scene_dir,
    )
    return segment


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--plan", required=True, type=Path, help="JSON 演示计划")
    parser.add_argument("--output", required=True, type=Path, help="最终 MP4 输出路径")
    parser.add_argument("--workdir", required=True, type=Path, help="生成字幕帧和中间视频的工作目录")
    args = parser.parse_args()

    try:
        plan_path = args.plan.expanduser().resolve()
        output_path = args.output.expanduser().resolve()
        workdir = args.workdir.expanduser().resolve()
        plan = read_plan(plan_path)
        ffmpeg = get_ffmpeg()
        if not FONT_PATH.is_file():
            raise DemoError(f"找不到中文字体：{FONT_PATH}")
        workdir.mkdir(parents=True, exist_ok=True)
        output_path.parent.mkdir(parents=True, exist_ok=True)

        prepared: list[dict[str, Any]] = []
        total_duration = 0.0
        any_local_tts = False
        for index, scene in enumerate(plan["scenes"], 1):
            scene_id = str(scene.get("id", f"scene-{index:02d}"))
            scene_dir = workdir / f"scene-{index:02d}"
            scene_dir.mkdir(parents=True, exist_ok=True)
            audio = resolve_input(scene.get("audio"), plan_path)
            if audio is None:
                audio = scene_dir / "narration.aiff"
                make_tts(scene["narration"].strip(), audio)
                audio_source = "local_tts"
                any_local_tts = True
            else:
                audio_source = "provided_audio"
            audio_duration = probe_duration(ffmpeg, audio)
            duration = max(float(scene["duration"]), audio_duration)
            total_duration += duration
            prepared.append({
                "index": index,
                "scene": scene,
                "scene_id": scene_id,
                "scene_dir": scene_dir,
                "audio": audio,
                "audio_source": audio_source,
                "audio_duration": audio_duration,
                "duration": duration,
                "image": resolve_input(scene.get("image"), plan_path),
            })
        if total_duration >= 180:
            raise DemoError(f"自动延长后的总时长为 {total_duration:.1f} 秒，必须小于 180 秒；请精简旁白或时长，不会自动加速。")

        srt_cues: list[str] = []
        segments: list[Path] = []
        global_offset = 0.0
        audio_report: list[dict[str, Any]] = []
        screenshot_report: list[dict[str, Any]] = []
        frame_count = 0
        total = len(prepared)
        for item in prepared:
            scene = item["scene"]
            base = make_base_frame(plan, scene, item["index"], total, item["image"])
            segment = build_scene(
                ffmpeg,
                item["scene_dir"],
                base,
                scene,
                item["audio"],
                item["duration"],
                global_offset,
                srt_cues,
            )
            segments.append(segment)
            frame_count += round(item["duration"] * FPS)
            audio_report.append({
                "scene_number": item["index"],
                "source": item["audio_source"],
                "duration_seconds": round(item["audio_duration"], 3),
                "scene_seconds": round(item["duration"], 3),
            })
            if item["image"] is not None:
                screenshot_report.append({"scene_number": item["index"], "sha256": sha256(item["image"])})
            global_offset += item["duration"]

        concat_file = workdir / "video.ffconcat"
        with concat_file.open("w", encoding="utf-8") as output:
            output.write("ffconcat version 1.0\n")
            for segment in segments:
                rel = os.path.relpath(segment, workdir)
                output.write(f"file '{rel}'\n")
        run_checked(
            [ffmpeg, "-hide_banner", "-loglevel", "error", "-y", "-f", "concat", "-safe", "0", "-i", str(concat_file), "-c", "copy", "-movflags", "+faststart", str(output_path)],
            message="拼接最终视频失败。",
            cwd=workdir,
        )
        actual_duration = probe_duration(ffmpeg, output_path)
        if actual_duration >= 180:
            raise DemoError(f"输出视频实际时长为 {actual_duration:.1f} 秒，必须小于 180 秒；未写出报告。")
        run_checked(
            [ffmpeg, "-hide_banner", "-loglevel", "error", "-i", str(output_path), "-f", "null", "-"],
            message="输出视频解码检查失败。",
        )

        srt_path = output_path.with_suffix(".srt")
        srt_path.write_text("\n".join(srt_cues).rstrip() + "\n", encoding="utf-8")
        report = {
            "duration_seconds": round(total_duration, 3),
            "actual_duration_seconds": round(actual_duration, 3),
            "frame_count": round(actual_duration * FPS),
            "fps": FPS,
            "width": WIDTH,
            "height": HEIGHT,
            "notice": FIXED_NOTICE,
            "scene_count": total,
            "audio_sources": audio_report,
            "local_tts_used": any_local_tts,
            "decode_check": "passed",
            "screenshots": screenshot_report,
            "sha256": {
                "video": sha256(output_path),
                "subtitles": sha256(srt_path),
            },
        }
        (workdir / "video-report.json").write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        print(f"视频：{output_path.name} ({total_duration:.1f} 秒, {frame_count} 帧)")
        print(f"字幕：{srt_path.name}")
        print("报告：video-report.json")
        return 0
    except DemoError as exc:
        print(f"错误：{exc}", file=sys.stderr)
        return 2
    except OSError as exc:
        print(f"错误：文件操作失败：{exc}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
