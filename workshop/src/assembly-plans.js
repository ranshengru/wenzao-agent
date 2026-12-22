import { SCULPTURE_MODELS, buildSculpture } from './sculptures.js';
import { buildFacetTopology } from './facet-topology.js';

const note='A4 纸样由独立编号三角片组成，不是一张连续裁切网。演示会显示当前橙色胶舌绕接缝折起、独立面片对位，以及同号边的闭合顺序；不模拟纸张厚度、胶水或接缝强度。纸样裁切、胶舌余量和整模闭合仍待实物验证。';

const plans={
  'a4-star-lantern':{
    prepare:'先找到同一组件的 12 片独立三角面片，沿实线裁下。橙色虚线是胶舌折线；按面片号逐片拼接，最后核对闭合边。数字步骤仍待整模纸样试作验证。',
    inspect:'检查六个环向扇区、上下尖点和闭合轮廓；动画中的对边关系来自同一拓扑，不代表纸张能无缝或无变形地闭合。',
    groups:[
      {title:'星棱双锥主体',partIds:['star-lantern-shell'],fold:'以一片三角面为基准，沿装配树逐片对齐相同共享边号，最后单独查看闭合边。默认模型共有 12 片、11 条树边和 7 条闭合边。',attach:'该候选只有一个闭合双锥组件，不存在组件间的接头。回看六个环向扇区和上下尖点的位置；纸片闭合、胶舌余量、强度和成品装配仍未验证。',camera:'iso'},
    ],
  },
  'moon-jelly':{
    prepare:'先识别伞盖、伞缘和触腕三个部件组；当前顺序用于观看几何关系，不代表已验证的手工装配流程。',
    inspect:'检查伞盖下缘、伞缘和各触腕的相对位置，并观察折面转动后的整体轮廓。',
    groups:[
      {title:'伞盖',partIds:['bell'],fold:'沿伞盖网格共享边逐步转折，观察半穹面如何闭合。',attach:'将已折伞盖置于当前模型位置，观察其下缘与其他部件的关系。',camera:'front'},
      {title:'伞缘',partIds:['bell-rim'],fold:'沿伞缘的三角面共享边转折，观察环形截面的变化。',attach:'对照伞盖底缘放置伞缘；此处仅示意相对位置，不指定接头或固定点。',camera:'top'},
      {title:'触腕',partPrefixes:['tentacle-'],fold:'逐步转折各触腕网格的共享边，观察下垂曲线与截面分段。',attach:'将触腕组放回伞盖下方的模型位置，检查它们与伞缘的空间关系。',camera:'front'},
    ],
  },
  'roaming-whale':{
    prepare:'先辨认鲸身纵轴与尾鳍方向，再依次查看鳍片和眼点；相对位置不等同于已确定的连接工艺。',
    inspect:'从侧面和斜视方向检查鲸身、水平尾鳍、两侧胸鳍、背鳍及眼点是否都进入完成姿态。',
    groups:[
      {title:'鲸身',partIds:['whale-body'],fold:'沿鲸身分段截面的共享边转折，观察长梭形主体由展开面形成的收分。',attach:'将鲸身作为当前演示的主体参考，后续部件仅按模型位置出现。',camera:'side'},
      {title:'尾鳍与背鳍',partIds:['tail-fluke','dorsal-fin'],fold:'分别沿水平尾鳍和背鳍的共享边转折，观察两个鳍面的朝向。',attach:'对照鲸身摆放尾鳍与背鳍；动画不表示真实接缝、胶点或固定角度。',camera:'side'},
      {title:'胸鳍',partIds:['left-flipper','right-flipper'],fold:'沿两片胸鳍的面片边界转折，观察它们向身体两侧伸展的轮廓。',attach:'将胸鳍置于鲸身两侧的模型位置，检查是否保持左右辨识。',camera:'front'},
      {title:'眼点',partIds:['whale-eye--1','whale-eye-1'],fold:'查看眼点网格折面变化；小部件会以刚性面片呈现。',attach:'对照鲸首两侧显示眼点位置，不推断实际的粘贴或开孔方法。',camera:'front'},
    ],
  },
  'moon-fox':{
    prepare:'先识别躯干、头部、四肢和回旋尾部，观察模型分件层级；分组次序是演示安排。',
    inspect:'检查狐身轮廓、耳与细吻、四足和回旋尾是否都回到完整模型位置。',
    groups:[
      {title:'狐身与颈肩',partIds:['fox-body','fox-neck'],fold:'沿躯干与颈肩网格的共享边转折，观察身体轴线和肩部起伏。',attach:'将狐身与颈肩放作主体参考，后续只展示几何相对位置。',camera:'side'},
      {title:'狐首、细吻与双耳',partIds:['fox-head','fox-muzzle','left-ear','right-ear'],fold:'分别转折头部、细吻和耳片面网格，观察尖耳与前伸吻部的轮廓。',attach:'对照主体摆放头部组；不以此步骤推断真实拼接边或固定方法。',camera:'front'},
      {title:'四肢',partIds:['leg-0','leg-1','leg-2','leg-3'],fold:'沿四足网格的共享边转折，查看腿部长度与朝向。',attach:'将四足放回躯干下方的模型位置，观察接近关系而非承重能力。',camera:'side'},
      {title:'回旋尾与尾尖',partIds:['fox-tail','tail-tip'],fold:'沿尾部截面面片转折，观察回旋路径与尾尖体块。',attach:'对照狐身后侧放置尾部组；尾部支撑和连接方式仍需另行试制。',camera:'iso'},
    ],
  },
  'brocade-koi':{
    prepare:'先沿鲤身纵轴辨认主体，再查看尾鳍、背鳍、胸鳍和两侧鳞片组。',
    inspect:'从侧面检查鱼身流线与尾鳍分叉，再从斜视方向检查鳍片和鳞片的相对位置。',
    groups:[
      {title:'鲤身',partIds:['koi-body'],fold:'沿鲤身共享边转折，观察纵向收分和躯干截面变化。',attach:'将鲤身置于当前模型位置作为主体参考。',camera:'side'},
      {title:'尾鳍与背鳍',partIds:['koi-tail','koi-dorsal'],fold:'沿尾鳍及背鳍面片的共享边转折，观察鱼鳍边缘和折面方向。',attach:'对照鲤身显示尾鳍与背鳍的模型位置，不表示已确定的真实接缝。',camera:'side'},
      {title:'左右胸鳍',partIds:['koi-fin--1','koi-fin-1'],fold:'分别转折左右胸鳍网格，查看两侧展开的轮廓。',attach:'将胸鳍放在鱼身两侧作位置对照；动画不代表鳍片固定工艺。',camera:'front'},
      {title:'两侧鳞片',partIds:['scale-0--1','scale-0-1','scale-1--1','scale-1-1','scale-2--1','scale-2-1','scale-3--1','scale-3-1','scale-4--1','scale-4-1'],fold:'逐个查看鳞片小网格的共享边转折，注意这是几何展示，不是鳞片裁切排版。',attach:'对照主体观察两侧鳞片的分布位置，不推断真实粘贴顺序。',camera:'iso'},
    ],
  },
  'fold-butterfly':{
    prepare:'先辨认蝶身与蝶首，再看前后翅、翼斑和触角；左右部件以模型坐标成对呈现。',
    inspect:'检查前后翅的大小层次、左右展开关系以及蝶身、蝶首和触角位置。',
    groups:[
      {title:'蝶身与蝶首',partIds:['butterfly-body','butterfly-head'],fold:'沿蝶身和蝶首面片共享边转折，观察躯干纵向轮廓。',attach:'将躯干组作为翅片位置参照；不指定未验证的实际连接方式。',camera:'front'},
      {title:'前后翅',partIds:['forewing--1','hindwing--1','forewing-1','hindwing-1'],fold:'依次转折左右前翅与后翅，比较两层翅面的棱线和轮廓。',attach:'按模型中的左右与前后关系显示翅片，不代表纸样拼接已定。',camera:'front'},
      {title:'翼斑与触角',partIds:['wing-spot--1','antenna--1','wing-spot-1','antenna-1'],fold:'查看翼斑和触角小部件的共享边转折，观察细节相对翼面的尺度。',attach:'将细节部件置于模型参考位置，实际粘接或裁切留量仍待试作。',camera:'iso'},
    ],
  },
  'lotus-lantern':{
    prepare:'先从外层到内层辨认花瓣组，再查看花心和短花蕊；层次仅表达当前数字模型。',
    inspect:'从顶部检查三层花瓣的杯形和间隙，再从斜视方向查看花心与花蕊位置。',
    groups:[
      {title:'外层花瓣',partIds:['lotus-petal-0','lotus-petal-1','lotus-petal-2','lotus-petal-3','lotus-petal-4','lotus-petal-5','lotus-petal-6','lotus-petal-7'],fold:'沿外层各花瓣网格共享边转折，观察宽瓣向上收拢的轮廓。',attach:'将外层花瓣组放回模型外圈作位置参考，不把它当作经过试装的顺序。',camera:'top'},
      {title:'中层花瓣',partIds:['lotus-petal-8','lotus-petal-9','lotus-petal-10','lotus-petal-11','lotus-petal-12','lotus-petal-13'],fold:'逐片转折中层花瓣面片，观察它们相对外瓣更靠内的杯形层次。',attach:'对照外层显示中层位置；未定义真实重叠量或粘接边。',camera:'top'},
      {title:'内层花瓣',partIds:['lotus-petal-14','lotus-petal-15','lotus-petal-16','lotus-petal-17'],fold:'转折内层较短花瓣的共享边，观察上扬瓣尖围出的中心空间。',attach:'将内层组定位在花心周围作模型示意，不表示实际安装角度已校准。',camera:'top'},
      {title:'花心',partIds:['lotus-heart'],fold:'沿花心网格面片转折，查看中心体块的多面轮廓。',attach:'将花心放在花瓣围合区域作位置对照。',camera:'iso'},
      {title:'短花蕊',partIds:['stamen-0','stamen-1','stamen-2','stamen-3'],fold:'查看短花蕊各自网格的折面变化和高度。',attach:'对照花心展示花蕊组；其裁片、连接和排列方式仍未验证。',camera:'top'},
    ],
  },
  'spiral-nautilus':{
    prepare:'先沿螺旋壳管由内向外观察，再辨认壳口短管和壳心。',
    inspect:'检查螺旋壳管、壳口短管和壳心的相对空间关系；连续纸片工艺未在此流程验证。',
    groups:[
      {title:'螺旋壳管',partIds:['nautilus-coil'],fold:'沿壳管网格共享边逐步转折，观察截面随螺旋路径扩大的变化。',attach:'将壳管作为模型主体参考，动画不说明连续裁片如何裁切或接缝。',camera:'iso'},
      {title:'壳口短管',partIds:['nautilus-siphon'],fold:'转折短管网格面片，查看末端截面和朝向。',attach:'对照主体显示短管所在位置，不推断实际拼接界面。',camera:'side'},
      {title:'壳心',partIds:['nautilus-core'],fold:'沿壳心网格共享边转折，观察中心多面体形态。',attach:'将壳心置于螺旋内侧作位置参考。',camera:'front'},
    ],
  },
  'cloud-bloom':{
    prepare:'识别单一封闭云形网格及其前后鼓起的轮廓；本造型没有独立底座部件。',
    inspect:'从正面检查云形剪影，从斜视方向观察网格由前后分层形成的体积。',
    groups:[
      {title:'云形主体',partIds:['cloud-body'],fold:'沿云形网格的共享边转折面片，观察中心鼓起如何衔接到外缘。',attach:'显示完成的单体云形模型；这一步不表示存在额外支撑或拼接件。',camera:'front'},
    ],
  },
  'origami-starburst':{
    prepare:'先辨认放射折面主体与正面星心，确认正视方向后再观察折面。',
    inspect:'从正面检查十二芒轮廓和星心位置，再斜视观察中心前后起伏。',
    groups:[
      {title:'放射折面',partIds:['starburst-core'],fold:'沿星芒主体的共享边刚性转折，观察放射尖瓣汇聚到中心的折面变化。',attach:'显示放射折面主体的完成位置；不推断真实裁切连桥或粘接位置。',camera:'front'},
      {title:'星心',partIds:['star-center'],fold:'转折星心网格的共享边，观察它与正面中心面的尺度关系。',attach:'将星心放在主体正面作位置参考，实际连接方法仍待纸样验证。',camera:'front'},
    ],
  },
  'spiral-leaf-lamp':{
    prepare:'识别七道螺旋灯带和顶部点饰；带间空隙属于当前模型几何，不等同于实测透光缝。',
    inspect:'绕模型观察灯带的上升方向、带间间隙及顶部点饰；不据此推断遮光率或装配强度。',
    groups:[
      {title:'第一组曲带',partPrefixBuckets:[{prefix:'spiral-band-',index:0,count:3}],fold:'沿第一组曲带的共享边转折，观察完整高度上的螺旋走势。',attach:'将第一组曲带显示在模型整体位置，不表示它们只占据某一高度区段。',camera:'front'},
      {title:'第二组曲带',partPrefixBuckets:[{prefix:'spiral-band-',index:1,count:3}],fold:'转折第二组曲带面片，观察完整高度上的带面与间隙关系。',attach:'对照第一组显示第二组曲带；它们同样沿整体高度延展。',camera:'iso'},
      {title:'第三组曲带',partPrefixBuckets:[{prefix:'spiral-band-',index:2,count:3}],fold:'沿第三组曲带共享边转折，观察曲带在整体轮廓中的空间穿插。',attach:'显示第三组曲带的模型位置，真实带端收口和拼接工艺仍未验证。',camera:'iso'},
      {title:'灯顶点饰',partIds:['pinwheel-crown'],fold:'查看顶部点饰网格的折面变化。',attach:'将点饰放回灯体顶部的演示位置，不指定实际固定方式。',camera:'top'},
    ],
  },
  'fold-mountain-orb':{
    prepare:'识别单一褶皱球面；注意环向折脊来自同一网格，不是另外贴上的小三角。',
    inspect:'从斜视方向检查交替折脊和分层起伏；该网格不代表承力结构或完整纸样。',
    groups:[
      {title:'交替折脊球面',partIds:['folded-orb'],fold:'沿褶皱球面网格的共享边转折，观察环向折脊与纵向起伏如何共同形成球形。',attach:'显示单体球面的最终模型姿态，不表示材料强度或可直接拼接。',camera:'iso'},
    ],
  },
  'mushroom-cap':{
    prepare:'先查看菌柄与菌盖两个主体，再查看分布在菌盖附近的点状片。',
    inspect:'从侧面检查菌盖相对菌柄的悬挑轮廓，再从斜视方向检查点状片位置。',
    groups:[
      {title:'菌柄',partIds:['mushroom-stem'],fold:'沿菌柄截面网格共享边转折，观察收腰形态。',attach:'将菌柄作为模型主体位置参考，不推断它已通过承重测试。',camera:'side'},
      {title:'菌盖',partIds:['mushroom-cap'],fold:'沿菌盖环向面片转折，观察盖顶到外缘的折面变化。',attach:'对照菌柄显示菌盖所在位置；实际悬挑和接缝尚未验证。',camera:'side'},
      {title:'菌盖点状片',partIds:['mushroom-spot-0','mushroom-spot-1','mushroom-spot-2','mushroom-spot-3','mushroom-spot-4','mushroom-spot-5','mushroom-spot-6','mushroom-spot-7'],fold:'查看点状片的折面和分布，不将其解释为已确定的裁切图案。',attach:'将点状片放回菌盖表面作相对位置示意，实际连接方法未验证。',camera:'top'},
    ],
  },
  'flying-saucer':{
    prepare:'先辨认舷盘与上下舱体，再观察舷灯分布；模型不含电气或光源结构。',
    inspect:'从侧面检查扁平舷盘和座舱轮廓，从斜视方向检查下舱及舷灯位置。',
    groups:[
      {title:'舷盘',partIds:['ufo-disc'],fold:'沿舷盘网格共享边转折，观察宽扁盘体的上下折面。',attach:'将舷盘放作主体位置参考；此步骤不表示实际接缝或密封方式。',camera:'side'},
      {title:'座舱与下舱',partIds:['ufo-cockpit','ufo-underbody'],fold:'分别转折座舱和下舱网格，观察舷盘上下的体量关系。',attach:'对照舷盘显示上下舱体位置，不推断其已具备结构固定。',camera:'side'},
      {title:'舷灯',partIds:['ufo-light-0','ufo-light-1','ufo-light-2','ufo-light-3','ufo-light-4','ufo-light-5','ufo-light-6','ufo-light-7'],fold:'查看各舷灯网格的折面变化与周向分布。',attach:'将舷灯显示在舷盘周围作几何位置参考；不代表有可工作的灯具。',camera:'top'},
    ],
  },
  'pagoda-glow':{
    prepare:'按塔身自下而上辨认塔基、塔身、四层飞檐节点和塔刹；层间关系为数字模型示意。',
    inspect:'从正面和斜视方向检查由下向上的收分、四层檐口及塔刹。',
    groups:[
      {title:'塔基',partIds:['pagoda-base'],fold:'沿塔基网格共享边转折，观察底部外扩的折面轮廓。',attach:'将塔基作为模型底部参考，不表示该部件已经验证自立。',camera:'front'},
      {title:'塔身',partIds:['pagoda-spine'],fold:'沿塔身网格共享边转折，观察向上收分的轴线。',attach:'对照塔基放置塔身位置，未指定真实连接边或承重方式。',camera:'front'},
      {title:'下两层飞檐',partIds:['pagoda-roof-0','pagoda-finial-0','pagoda-roof-1','pagoda-finial-1'],fold:'按模型层级转折第一、二层檐面及其节点，观察外扩檐口的折面。',attach:'依数字模型显示下两层檐口相对塔身的位置，不当作实际拼接指引。',camera:'side'},
      {title:'上两层飞檐',partIds:['pagoda-roof-2','pagoda-finial-2','pagoda-roof-3','pagoda-finial-3'],fold:'转折第三、四层檐面及节点，观察层级逐渐缩小的变化。',attach:'将上两层放回塔身对应高度作相对位置示意。',camera:'side'},
      {title:'塔刹',partIds:['pagoda-finial'],fold:'沿塔刹网格共享边转折，观察顶部收尖轮廓。',attach:'将塔刹显示在顶层上方；真实安装方式尚未定义。',camera:'front'},
    ],
  },
  'ringed-planet':{
    prepare:'先辨认行星主体、三道星环和小卫星，注意星环与球体的穿插只是空间示意。',
    inspect:'从斜视方向检查行星与环带穿插关系，再检查小卫星相对位置。',
    groups:[
      {title:'行星主体',partIds:['planet-core'],fold:'沿行星网格共享边转折，观察球体折面的连续变化。',attach:'将行星主体作为星环位置的空间参考，不表示承力点。',camera:'front'},
      {title:'三道星环',partIds:['planet-ring-0','planet-ring-1','planet-ring-2'],fold:'逐道转折星环管面共享边，观察环带截面和绕行路径。',attach:'显示三道星环与行星的穿插姿态；真实支撑和连接位置未验证。',camera:'iso'},
      {title:'小卫星',partIds:['planet-moon'],fold:'沿小卫星网格面片转折，查看其低面数球体轮廓。',attach:'将小卫星放回模型相对位置作空间关系示意。',camera:'iso'},
    ],
  },
  'sea-urchin':{
    prepare:'先识别海胆壳体，再将棘刺按模型顺序分成两组观察；分组不表示真实安装次序。',
    inspect:'从斜视和顶部检查壳体轮廓、棘刺放射方向及整体完成状态。',
    groups:[
      {title:'海胆壳体',partIds:['urchin-shell'],fold:'沿壳体面片共享边转折，观察多面外壳如何围合。',attach:'将壳体作为棘刺位置的参照，不推断它可承受刺的实际载荷。',camera:'iso'},
      {title:'第一组棘刺',partPrefixBuckets:[{prefix:'urchin-spine-',index:0,count:2}],fold:'逐个转折第一组棘刺网格，查看长短变化和放射方向。',attach:'对照壳体显示第一组棘刺的位置；不指定插接或胶点。',camera:'iso'},
      {title:'第二组棘刺',partPrefixBuckets:[{prefix:'urchin-spine-',index:1,count:2}],fold:'转折第二组棘刺网格，观察其与第一组交错形成的外轮廓。',attach:'将第二组放回模型位置并检查完整放射轮廓，实际固定仍待试作。',camera:'top'},
    ],
  },
};

function numericSuffix(id,prefix){
  const match=id.slice(prefix.length).match(/^(\d+)/);
  return match?Number(match[1]):Number.MAX_SAFE_INTEGER;
}

function resolveGroups(config,parts){
  const actualIds=parts.map(part=>part.id),actual=new Set(actualIds);
  return config.groups.map(group=>{
    const ids=new Set((group.partIds??[]).filter(id=>actual.has(id)));
    for(const prefix of group.partPrefixes??[])for(const id of actualIds)if(id.startsWith(prefix))ids.add(id);
    for(const bucket of group.partPrefixBuckets??[]){
      const matches=actualIds.filter(id=>id.startsWith(bucket.prefix)).sort((a,b)=>numericSuffix(a,bucket.prefix)-numericSuffix(b,bucket.prefix)||a.localeCompare(b));
      matches.forEach((id,index)=>{if(Math.floor(index*bucket.count/Math.max(1,matches.length))===bucket.index)ids.add(id);});
    }
    return {...group,partIds:[...ids]};
  }).filter(group=>group.partIds.length>0);
}

function assertPlan(modelId,parts,groups){
  const actual=new Set(parts.map(part=>part.id)),assigned=new Set();
  for(const group of groups){
    if(!Array.isArray(group.partIds)||group.partIds.length===0)throw new Error(`造型 ${modelId} 存在空部件组`);
    for(const partId of group.partIds){
      if(!actual.has(partId))throw new Error(`造型 ${modelId} 的步骤引用了未知部件 ${partId}`);
      if(assigned.has(partId))throw new Error(`造型 ${modelId} 的部件重复分组 ${partId}`);
      assigned.add(partId);
    }
  }
  const missing=[...actual].filter(partId=>!assigned.has(partId));
  if(missing.length)throw new Error(`造型 ${modelId} 缺少步骤部件：${missing.join(', ')}`);
}

export function buildAssemblyPlan(model){
  const modelId=typeof model==='string'?model:(model?.params?.model??model?.model??model?.id);
  const metadata=SCULPTURE_MODELS.find(item=>item.id===modelId),config=plans[modelId];
  if(!metadata||!config)throw new Error('未知造型，无法生成面片装配步骤');
  const input=typeof model==='object'&&model!==null?(model.params??(model.model?model:{model:modelId})):{model:modelId};
  const parts=Array.isArray(model?.parts)?model.parts:buildSculpture(input).parts;
  const groups=resolveGroups(config,parts);
  assertPlan(modelId,parts,groups);
  const topologySummary=parts.map((part,index)=>buildFacetTopology(part,index)).reduce((summary,topology)=>({
    faces:summary.faces+topology.part.faces.length,
    treeEdges:summary.treeEdges+topology.order.length-1,
    closureEdges:summary.closureEdges+topology.closureEdges.length,
  }),{faces:0,treeEdges:0,closureEdges:0});
  const steps=[{
    id:'prepare',title:'准备与辨认',description:`${config.prepare}纸样由独立三角面片组成，按动画顺序使用相同组件、面片和共享边编号对位。`,action:'prepare',partIds:[],duration:5,camera:'iso',
  }];
  groups.forEach((group,index)=>{
    steps.push({
      id:`fold-${index+1}`,title:`折舌拼接：${group.title}`,description:`模型观察要点：${group.fold}纸样步骤：先折起当前接缝的橙色胶舌，再将独立面片移到模型位置，按同号边对位粘接。动画同步显示胶舌折起、面片移动和闭合边；未模拟纸厚、胶水或实际接缝强度。`,action:'fold',partIds:[...group.partIds],duration:4,camera:group.camera,
    });
    steps.push({
      id:`attach-${index+1}`,title:`位置示意：${group.title}`,description:group.attach,action:'attach',partIds:[...group.partIds],duration:3,camera:'iso',
    });
  });
  steps.push({
    id:'inspect',title:'检查完成模型',description:config.inspect,action:'inspect',partIds:[],duration:5,camera:'iso',
  });
  const notice=`${note} 当前造型共有 ${parts.length} 个组件、${topologySummary.faces} 个面片：装配树包含 ${topologySummary.treeEdges} 条逐片对位边，另有 ${topologySummary.closureEdges} 条闭合边在组件末段核对。`;
  return {modelId,title:metadata.name,notice,steps};
}
