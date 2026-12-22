# 纹造工坊视觉素材记录 · 2026-10-25

本次使用 Codex 内置 imagegen，共生成两张图片。没有调用外部图像 API，也没有将生成图片作为程序纸样、真实实物照片或研究证据。

## 界面方向

文件：`ui-direction.png`。仅用于确定布局、色彩、材质、字级和留白，未作为整页图片铺入网页。

提示词方向记录（整理版）：为中文纸艺灯罩设计工具“纹造工坊 WENZAO”生成高保真桌面界面。暖白棉纸、森林绿与铜色，克制的编辑式排版；顶部自有品牌和设计/画廊/制作指南导航；主标题“让纹样，亮起来。”，副标题“从一张纸，到一盏有故事的灯。”，右侧真实纸感方形灯罩概念效果。下方四区工作台包含三组可选纹样与参数、90×140 mm 平面裁切图、可点亮的立体预览、几何检查与导出。无获奖标识、虚构效果指标或第三方品牌。

## 主视觉

归档原图：`lantern-concept-v2.png`。
网页素材：`../../public/workshop/media/lantern-concept-v2.webp`（由原图编码为 WebP）。
参考一：程序真实导出的 `actual-flower-pattern.svg`，转换为 `actual-flower-pattern.png` 后输入。
参考二：`ui-direction.png`，仅作视觉方向。

完整主视觉提示词：

Use case: sketch-to-render. Asset type: text-free photorealistic concept hero artwork for a real Chinese paper-lantern design web application. Input image 1 is the ACTUAL supported flat paper pattern: cream is retained cardstock, dark green shapes are cutout holes. Preserve this geometry's distinctive simple radial eight-petal flower/sun, broad circular annulus, central circular dots, small top and bottom holes, and the narrow retained bridge breaking the annulus at lower right. The four sides of the box should repeat this supported pattern; do not replace it with ornate vines, lace, mandalas, random flowers or more complex unsupported designs. Input image 2 is a website mockup used ONLY for visual art direction: warm cream cotton paper, rich forest-green typography outside the asset, handcrafted material feel, warm side lighting and a simple elegant studio. Transform the actual flat pattern into a convincing upright four-sided SQUARE cardstock lamp with each face proportions 90 mm wide by 140 mm high, cream slightly textured matte cardstock, believable thin cut edges and folds, open top, a small low-voltage LED light inside. Create a polished landscape product concept scene with the lamp occupying the right half, three-quarter view showing two faces, soft amber light through the cutouts and accurate-looking shadows on a light warm matte wood studio surface. Keep the left 40 percent almost empty warm ivory with soft diffuse light so live HTML text can be overlaid there; no strong dark shadows on the left. The lamp remains fully inside the image with generous top and bottom breathing room. Rich but restrained paper texture, cinematic side light, delicate cutout shadow, premium editorial craft photography; avoid plasticky material, shiny gold metal, fabric, hanging lantern shape, props blocking the design or huge glares. Wide landscape composition, high resolution. No text, no letters, no watermark, no logo, no interface controls, no award badges. This image is clearly a digital product concept, not a photograph documenting a completed physical prototype.

## 实现边界

- 页面标题、按钮、排版、画廊、参数和几何提示均由原生 HTML/CSS/SVG 实现。
- 可拖动灯罩由 Three.js 依据当前保留纸面几何生成；生成图片不参与检查和导出。
- 主视觉标有“数字概念效果 · 非实物照片”，它不是材质、强度、装配或光学验证。
- 试制记录没有演示数据；物理样件和用户任务数据由实际制作与试用后填写。
- Luna 参与界面审查与试制记录模块实现；应在竞赛材料中如实披露工具使用和学生的真实工作。
