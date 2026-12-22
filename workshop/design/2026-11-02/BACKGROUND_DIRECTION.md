# 背景方向：纸白展厅

2026-11-02 已按此方向修改源文件并发布，构建与公网文件核对通过；浏览器控制关闭，实际视觉效果尚未复查。概念图由内置图像生成工具制作，不是实物照片或当前网页截图。

## 推荐

默认采用概念图左侧：暖纸白页面、浅灰米展示背景、柔和的接触阴影。点亮展示采用右侧炭褐灰背景，保留灯底一小片暖光。

- 页面底色参考 #F6F4EF；场景参考 #E8E4DC；夜景参考 #35312D。实际网页实施需看真实渲染再校色。
- 展示区与页面自然衔接，弱化外框；墙面与台面之间不画明显的分界线。
- 灯身保持暖白纸色与细微纸纤维，关闭外壳橙色自发光；暖色集中在内衬、镂空与灯底附近。
- 维持两片三面外壳的六棱几何与当前真实裁切轮廓，概念图不作为尺寸或实体效果的验证。
- 不添加布景道具、强纹理或抢眼动画。深绿作为文字/按钮的小面积点缀。
- 实施时继续使用可旋转的真实模型，按该方向调整背景、材质、灯光与阴影。

## 概念图

![日景与点亮背景概念](/Users/apple/Developer/python-apps/wenzao-workshop/design/2026-11-02/paper-gallery-background-concept.png)

## 生成记录

- 方式：内置 image_gen 工具，未用 CLI 或 API 密钥。
- 输入：上一版 J2 连接演示截图，仅参考灯体比例与竹影/月亮图案。
- 输出：paper-gallery-background-concept.png。
- 取舍：采用左侧作为默认背景；右侧作为点亮状态。生成图纸纤维与光晕仅是目标质感，不能宣称现网页或实物已达到。

完整提示词：

Use case: product-mockup. Generate ONE landscape art-direction concept board comparing TWO website product-stage backgrounds side by side, with equal panel widths. This is a new visual concept, not an edit preserving the screenshot UI. Input image 1 is ONLY a reference for the very simple paper lamp's proportions and bamboo/crescent cutout motif. Discard its interface, typography, green background, yellow cardboard look, connection labels and unfinished seam. Show the SAME completed modest DIY hexagonal-prism paper lamp in both panels: height 200 mm, across-corners width 100 mm, six straight vertical flat sides made from two three-face paper pieces, open top and bottom, no lid or pagoda roof, two unobtrusive glued vertical seams. Keep it recognizably simple and hand-buildable, with a few broad bamboo stems/leaves and a crescent cut out of the flat faces and thin translucent paper behind the openings. Three faces visible, accurate polygonal geometry, same camera and product size in both panels. Outer shell is matte neutral warm-white paper, NEVER yellow cardboard, and is not self-luminous. Left panel: daytime gallery, an airy pale warm greige seamless floor/backdrop around #E8E4DC with gentle daylight gradient, faint diffuse side illumination, a soft physical contact shadow and very restrained reflected warm LED light inside; the white paper outline must remain clearly visible against the background. Right panel: quiet evening display, low-saturation charcoal-brown seamless background around #35312D, same paper lamp lit internally with restrained warm light around 2700K, warm cutout openings and a small diffuse pool of light at the foot, keep nuanced neutral ivory on the paper planes and retain visible folds, no overexposed glowing tube. Overall page/margins warm off-white around #F6F4EF, premium calm lighting-design editorial presentation, generous negative space around each lamp, realistic studio-render quality showing paper material. No text, no labels, no website UI, no numbers, no watermarks. No houseplants, furniture, books, cups, flowers, pedestals, curtains, visible windows, props, electrical wiring or people. No ornate lace, extra laser patterns, new structural supports, cylinders, rounded walls, fancy origami or fantastical unbuildable shape. The purpose is to compare a pale paper gallery background versus a subdued dark evening background while the actual simple paper lamp remains the focus.
