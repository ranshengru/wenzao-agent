// 新项目追加到此数组。首个 featured 项目使用横向展示，其余自动排成网格。
// 封面放在 public/images；项目状态和能力应与实际完成情况一致。
export const projects=[
  {
    id:'wenzao',title:'纹造工坊',subtitle:'WENZAO WORKSHOP',
    tagline:'让一室光，慢下来。',
    description:'面向 A4 手工制作的植物影灯设计原型。竹影、麦浪与蕨叶构图共用真实裁切轮廓，提供六棱预折演示、编号胶舌、透光内衬与完整 A4 纸样。',
    category:'创意工具',status:'研发中',year:'2026',introPath:'/projects/wenzao/',
    intro:{
      lead:'把竹影与月光留在纸上，用两片 A4 外壳围成一盏自己的植物影灯。',
      overview:'纹造工坊当前主推月下竹影纸灯：以原创程序化植物剪影为构图，每片外壳为一整片连通纸面，分成三个平面并沿两条纵向折线成形。两片外壳通过 J1、J2 两个 10 mm 胶舌围合，透光内衬有独立模板和对应固定位置。网页预览、A4 外壳和内衬共用同一套毫米尺寸与裁切轮廓。数字设计仍需真实打印、裁切、预折、胶接与点亮试作。',
      sections:[
        {eyebrow:'01 / BOTANICAL LIGHT',title:'让完整的植物构图承接光。',body:'三组构图分别为月下竹影、风吹麦浪、林间蕨影，可调整疏密、灯高、对角宽度及预览纸色。图案保留边框与接缝胶面，生成时检查保留纸面的连通关系。',items:['主推为六棱灯罩，每片沿 F1 / F2 两条折线预折','实时三维使用同一植物裁切轮廓','透光纸与成品电池 LED 需另行准备']},
        {eyebrow:'02 / MADE TO CONNECT',title:'两个接缝，每个都有可裁切的胶舌。',body:'外壳 A 右侧 J1 对应 B 左侧，外壳 B 右侧 J2 对应 A 左侧。内衬 L-A、L-B 对应外壳背面，预留胶面不进入植物裁切区域。',items:['全套 5 页 A4：2 外壳、2 内衬模板、1 桌面定位图','胶舌根部只压折，不画成切断线','最后一缝从上下开口按压']},
        {eyebrow:'03 / DIGITAL CHECKS',title:'先检查连接，再走向纸上。',body:'数字检查覆盖纸面连通、接缝对应、预折时平面尺寸保持、六边形截面、内衬覆盖和 A4 页面范围。它们不能替代真实纸张、胶水和光源条件下的试作。',items:['旧版 17 款形态中 14 款缺少跨部件接头定义，制作入口已停用','普通纸先核对裁切和接口，再确定最终纸材','实体站立、裁切用时与真实光影尚待验证']},
        {eyebrow:'04 / NEXT EDITION',title:'让实物结果决定下一次迭代。',body:'先完成植物影灯的完整打印、裁切、内衬粘贴、围合与点亮记录。水母造型和连续折纹纸灯作为后续进阶方向，需先完成各自真实连接结构。',items:['保留失败与修订过程','根据真实试作改善构图和操作说明','第三方参考作品只作研究，不冒充本项目成果']},
      ],status:'当前为数字设计与可操作原型；尚无完整实物试作记录。',
    },
    cover:'/images/wenzao-botanical-lamp.jpg',coverAlt:'纹造工坊六棱月下竹影纸灯的三维连接演示，非实物照片',heroCover:'/images/wenzao-botanical-lamp.jpg',heroAlt:'六棱竹影纸灯 J2 接缝的三维连接演示',
    href:'/workshop/',notes:'/workshop/#plan',tags:['植物影灯','配对胶舌','A4 打印','透光内衬'],
    note:'外壳、胶舌和内衬同源生成；真实纸材与完整实物制作仍待验证。',featured:true,
  },
];

// MIGRATED PROJECT COLLECTION
projects.push(...[
  {
    "id": "coffee",
    "title": "咖啡圈 · 社区与代码交流",
    "subtitle": "COFFEE CIRCLE",
    "tagline": "把日常分享，与代码交流连在一起。",
    "description": "基于 Java Servlet、JSP 和 MySQL 的社区项目，围绕用户、帖子、评论、点赞、好友与私信展开，并保留 Java 实验室和代码仓库模块。",
    "category": "社区与协作",
    "status": "静态界面预览",
    "tags": [
      "Servlet / JSP",
      "社区互动",
      "代码仓库",
      "MySQL"
    ],
    "note": "当前可预览页面；登录、发帖、私信与在线编译暂未开放。",
    "launchLabel": "打开咖啡圈预览",
    "color": [
      "#eee5db",
      "#704f3c",
      "#c6a88c"
    ],
    "kind": "coffee",
    "year": "2026",
    "introPath": "/projects/coffee/",
    "href": "/apps/coffee/",
    "cover": "/images/coffee-cover.svg",
    "coverAlt": "咖啡圈 · 社区与代码交流项目主题插画",
    "heroCover": "/images/coffee-cover.svg",
    "heroAlt": "咖啡圈 · 社区与代码交流项目主题插画",
    "nextTitle": "打开项目的独立入口。",
    "nextCopy": "当前可预览页面；登录、发帖、私信与在线编译暂未开放。",
    "intro": {
      "lead": "基于 Java Servlet、JSP 和 MySQL 的社区项目，围绕用户、帖子、评论、点赞、好友与私信展开，并保留 Java 实验室和代码仓库模块。",
      "overview": "当前可预览页面；登录、发帖、私信与在线编译暂未开放。",
      "status": "当前可预览页面；登录、发帖、私信与在线编译暂未开放。",
      "sections": [
        {
          "eyebrow": "01 / PROJECT NOTES",
          "title": "从分享内容，到建立联系。",
          "body": "项目围绕帖子与用户展开，代码中包含评论、点赞、好友请求、私信与公告等模块，也保留后台管理界面。",
          "items": [
            "帖子、评论与点赞",
            "好友关系与私信",
            "用户、内容与公告管理"
          ]
        },
        {
          "eyebrow": "02 / PROJECT NOTES",
          "title": "用分层代码理解 Java Web。",
          "body": "工程按 Servlet、Service、DAO 与实体分层，使用 JDBC 处理数据，并保留过滤器、页面模板、SQL 与部署资料。",
          "items": [
            "Java Servlet 与 JSP",
            "原生 JDBC 与 MySQL",
            "源码、部署包及项目文档"
          ]
        },
        {
          "eyebrow": "03 / PROJECT NOTES",
          "title": "把代码交流也放进社区。",
          "body": "现有源码还保留 Java 实验室与代码仓库相关模块。当前展示这些模块的页面范围，在线编译和执行服务暂未启用。",
          "items": [
            "代码分享、详情与收藏相关源码",
            "Java 实验室页面与服务端代码",
            "当前不执行用户提交的代码"
          ]
        },
        {
          "eyebrow": "04 / PROJECT NOTES",
          "title": "原有界面，清楚的开放范围。",
          "body": "独立入口沿用备份中的页面样式，提供不含历史用户记录的静态预览。账号与互动功能等待后续开放。",
          "items": [
            "原页面视觉与基础导航",
            "登录界面仅供浏览",
            "业务记录与配置保存在私有目录"
          ]
        }
      ]
    }
  },
  {
    "id": "eduforge",
    "title": "EduForge · 综合 AI 老师",
    "subtitle": "EDUFORGE / A3",
    "tagline": "把一次卡住，变成下一步理解。",
    "description": "围绕教材与学习任务设计的 AI 学习平台。通过引导式对话、教材检索、学习路径和错题模块，探索从发现问题到继续练习的学习流程。",
    "category": "学习与文化",
    "status": "界面预览",
    "tags": [
      "引导式学习",
      "教材检索",
      "学习路径",
      "React / FastAPI"
    ],
    "note": "保留当前部署版与 A3 历史版本；预览中的登录、问答与数据功能暂未开放。",
    "launchLabel": "查看前端预览",
    "color": [
      "#e8eddf",
      "#385644",
      "#b9c694"
    ],
    "kind": "learning",
    "year": "2026",
    "introPath": "/projects/eduforge/",
    "href": "/apps/eduforge/",
    "cover": "/images/eduforge-cover.svg",
    "coverAlt": "EduForge · 综合 AI 老师项目主题插画",
    "heroCover": "/images/eduforge-cover.svg",
    "heroAlt": "EduForge · 综合 AI 老师项目主题插画",
    "nextTitle": "打开项目的独立入口。",
    "nextCopy": "保留当前部署版与 A3 历史版本；预览中的登录、问答与数据功能暂未开放。",
    "intro": {
      "lead": "围绕教材与学习任务设计的 AI 学习平台。通过引导式对话、教材检索、学习路径和错题模块，探索从发现问题到继续练习的学习流程。",
      "overview": "保留当前部署版与 A3 历史版本；预览中的登录、问答与数据功能暂未开放。",
      "status": "保留当前部署版与 A3 历史版本；预览中的登录、问答与数据功能暂未开放。",
      "sections": [
        {
          "eyebrow": "01 / PROJECT NOTES",
          "title": "围绕卡点，组织一次学习。",
          "body": "项目从学习画像、学习资源与路径出发，把 AI 老师、模拟练习和错题整理串成学习流程。当前代码保留补码运算与进程调度两条引导剧本。",
          "items": [
            "一次聚焦一个问题的引导对话",
            "依据教材内容组织检索与回答",
            "学习资源、路径与错题相关页面"
          ]
        },
        {
          "eyebrow": "02 / PROJECT NOTES",
          "title": "让回答能找到教材依据。",
          "body": "技术底座采用 React 与 FastAPI，并保留基于 pgvector 的教材检索、结构化判定与多模块协作代码。实际教学效果仍需通过真实任务验证。",
          "items": [
            "React / TypeScript 前端",
            "FastAPI 后端与 PostgreSQL 数据结构",
            "保留知识库、桌面端和历史文档"
          ]
        },
        {
          "eyebrow": "03 / PROJECT NOTES",
          "title": "先看界面，再逐步开放在线能力。",
          "body": "当前入口展示已迁移的前端版本。登录、模型对话、个人记录等依赖在线服务的操作暂不可用。",
          "items": [
            "当前版本与历史版本均已收录",
            "页面仅展示实际已有能力",
            "不宣称已取得学习效果验证"
          ]
        }
      ]
    }
  },
  {
    "id": "tengwang",
    "title": "滕王阁 · 数字游览",
    "subtitle": "TENGWANG PAVILION",
    "tagline": "沿着一座楼，走进一段文化。",
    "description": "以滕王阁为主题的 Python Web 实践，结合景点内容、游览页面与互动模块，探索文化内容在网页中的组织与呈现。",
    "category": "学习与文化",
    "status": "页面预览",
    "tags": [
      "文化展示",
      "数字游览",
      "Python Web",
      "双版本留存"
    ],
    "note": "两个已有版本均保留；需要在线服务的互动功能暂未开放。",
    "launchLabel": "打开游览入口",
    "color": [
      "#eee4d7",
      "#805439",
      "#c8a079"
    ],
    "kind": "pavilion",
    "year": "2026",
    "introPath": "/projects/tengwang/",
    "href": "/apps/tengwang/",
    "cover": "/images/tengwang-cover.svg",
    "coverAlt": "滕王阁 · 数字游览项目主题插画",
    "heroCover": "/images/tengwang-cover.svg",
    "heroAlt": "滕王阁 · 数字游览项目主题插画",
    "nextTitle": "打开项目的独立入口。",
    "nextCopy": "两个已有版本均保留；需要在线服务的互动功能暂未开放。",
    "notes": "/apps/tengwang-classic/",
    "notesLabel": "查看另一版本",
    "intro": {
      "lead": "以滕王阁为主题的 Python Web 实践，结合景点内容、游览页面与互动模块，探索文化内容在网页中的组织与呈现。",
      "overview": "两个已有版本均保留；需要在线服务的互动功能暂未开放。",
      "status": "两个已有版本均保留；需要在线服务的互动功能暂未开放。",
      "sections": [
        {
          "eyebrow": "01 / PROJECT NOTES",
          "title": "以真实地点组织网页内容。",
          "body": "项目围绕滕王阁的文化内容与游览场景展开，通过网页页面、图像和文字建立浏览路径。",
          "items": [
            "滕王阁主题内容与视觉资源",
            "已有的游览与内容页面",
            "独立项目入口"
          ]
        },
        {
          "eyebrow": "02 / PROJECT NOTES",
          "title": "保留两个开发阶段。",
          "body": "已收录 Tengwang_Pavilion 与“计算机设计大赛”两个目录版本，保留它们各自的页面、脚本、静态资源与数据库脚本。",
          "items": [
            "两个版本完整留存",
            "保留原有素材与页面结构",
            "版本差异按代码实际内容整理"
          ]
        },
        {
          "eyebrow": "03 / PROJECT NOTES",
          "title": "在线互动，等待后续开放。",
          "body": "当前项目入口提供独立页面预览。问答、记录和管理等依赖在线服务的功能暂不可用。",
          "items": [
            "展示内容与在线能力分开标注",
            "不把静态预览描述为完整在线服务",
            "后续可按版本逐步开放"
          ]
        }
      ]
    }
  },
  {
    "id": "lab",
    "title": "实验室检测管理系统",
    "subtitle": "LAB MANAGEMENT",
    "tagline": "从检测需求，到订单与回款。",
    "description": "面向实验室检测业务的 Python Web 项目，围绕客户、检测项目、需求、订单、回款与提成管理组织日常工作。",
    "category": "管理与效率",
    "status": "界面预览",
    "tags": [
      "检测业务",
      "订单管理",
      "回款 / 提成",
      "Python Web"
    ],
    "note": "项目文件已收录，当前在线管理功能暂未开放。",
    "launchLabel": "查看项目入口",
    "color": [
      "#e1e9eb",
      "#3c6670",
      "#9dbcc2"
    ],
    "kind": "lab",
    "year": "2026",
    "introPath": "/projects/lab/",
    "href": "/apps/lab/",
    "cover": "/images/lab-cover.svg",
    "coverAlt": "实验室检测管理系统项目主题插画",
    "heroCover": "/images/lab-cover.svg",
    "heroAlt": "实验室检测管理系统项目主题插画",
    "nextTitle": "打开项目的独立入口。",
    "nextCopy": "项目文件已收录，当前在线管理功能暂未开放。",
    "intro": {
      "lead": "面向实验室检测业务的 Python Web 项目，围绕客户、检测项目、需求、订单、回款与提成管理组织日常工作。",
      "overview": "项目文件已收录，当前在线管理功能暂未开放。",
      "status": "项目文件已收录，当前在线管理功能暂未开放。",
      "sections": [
        {
          "eyebrow": "01 / PROJECT NOTES",
          "title": "围绕日常管理展开。",
          "body": "从客户与检测项目入手，代码保留检测需求、报价转单、订单与回款相关流程，并包含用户和提成管理页面。",
          "items": [
            "客户与检测项目管理",
            "需求、报价与订单页面",
            "回款与提成管理页面"
          ]
        },
        {
          "eyebrow": "02 / PROJECT NOTES",
          "title": "把界面和业务放在一起留存。",
          "body": "从检测需求与报价开始，逐步关联订单与回款，再进入用户与提成管理。网页将这些业务集中到导航与列表界面中。",
          "items": [
            "客户与需求关联",
            "报价与订单处理",
            "回款记录和提成页面"
          ]
        },
        {
          "eyebrow": "03 / PROJECT NOTES",
          "title": "当前入口与可用范围。",
          "body": "在线管理尚未开放，当前入口提供原有页面的静态预览，列表不包含真实业务数据。",
          "items": [
            "当前不提供登录与数据写入",
            "页面使用空数据预览",
            "恢复在线功能后更新页面状态"
          ]
        }
      ]
    }
  },
  {
    "id": "arcade",
    "title": "全能导航站 · 游戏与工具",
    "subtitle": "GAMES & TOOLS HUB",
    "tagline": "游戏与工具，放在同一个入口。",
    "description": "一个集成小游戏与网页工具的站点。休闲与益智游戏、科学计算器、图片尺寸调整、媒体转换和 PDF 页面集中收录，保留现有网页的整体组织。",
    "category": "游戏与工具",
    "status": "已上线",
    "tags": [
      "小游戏",
      "计算器",
      "图片 / 媒体",
      "统一入口"
    ],
    "note": "游戏与工具集成在同一站点，具体功能以当前开放状态为准。",
    "launchLabel": "进入游戏与工具站",
    "color": [
      "#eee8d9",
      "#7e653b",
      "#c5b17d"
    ],
    "kind": "arcade",
    "href": "https://game.125791.xyz/",
    "year": "2026",
    "introPath": "/projects/arcade/",
    "cover": "/images/arcade-cover.svg",
    "coverAlt": "全能导航站 · 游戏与工具项目主题插画",
    "heroCover": "/images/arcade-cover.svg",
    "heroAlt": "全能导航站 · 游戏与工具项目主题插画",
    "nextTitle": "打开项目的独立入口。",
    "nextCopy": "打开升级后的游戏与工具整合站，浏览和使用当前页面。",
    "intro": {
      "lead": "一个集成小游戏与网页工具的站点。休闲与益智游戏、科学计算器、图片尺寸调整、媒体转换和 PDF 页面集中收录，保留现有网页的整体组织。",
      "overview": "游戏与工具集成在同一站点，具体功能以当前开放状态为准。",
      "status": "游戏与工具集成在同一站点，具体功能以当前开放状态为准。",
      "sections": [
        {
          "eyebrow": "01 / PROJECT NOTES",
          "title": "把游戏和工具收在同一站。",
          "body": "按现有站点的导航与分类组织内容，不把每个小游戏或工具拆成独立项目。",
          "items": [
            "休闲与益智类网页游戏",
            "科学计算与图形计算页面",
            "图片、媒体与 PDF 相关工具"
          ]
        },
        {
          "eyebrow": "02 / PROJECT NOTES",
          "title": "保留现有网页的使用路径。",
          "body": "项目入口直接访问 game.125791.xyz，游戏库与工具工坊保持在同一站点中，不拆分为多个展示项目。",
          "items": [
            "原有导航站首页",
            "游戏库与具体游戏页面",
            "同一站点中的工具入口"
          ]
        },
        {
          "eyebrow": "03 / PROJECT NOTES",
          "title": "页面可浏览，在线能力按实际开放。",
          "body": "小游戏、工具与账号相关功能均按站点当前开放状态提供。",
          "items": [
            "前端页面与资源已保存",
            "工具箱服务端文件一并保留",
            "当前不启动新的处理服务"
          ]
        }
      ]
    }
  }
]);
