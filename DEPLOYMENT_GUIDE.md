# Streamer-Buddy 2.0 部署与上线指南

本指南帮助你在 **微信开发者工具** 中 5 分钟完成云函数部署、云数据库建表与体验版发布。

---

## 一、微信开发者工具部署步骤

### 1. 上传并部署 2 个云函数（右键 -> 上传并部署：云端安装依赖）
在左侧文件树 `cloudfunctions/` 目录下，分别右键点击以下两个文件夹，选择 **「上传并部署：云端安装依赖」**：
1. `cloudfunctions/getWeather`（已重构为实时天气 + 紫外线 + 全国城市搜索/定位）
2. `cloudfunctions/aiAssistant`（统一代理 DeepSeek 文本 + 多模态识图，包含设备排障、6场景文案与3人设树洞）

> **安全建议**：目前你的 DeepSeek API Key 写在本地忽略文件 `cloudfunctions/aiAssistant/config.local.js`（已加入 `.gitignore`，不会提交到 GitHub）。部署到云端后，也可以在 **微信云开发控制台 → 云函数 → `aiAssistant` → 配置 → 环境变量** 中配置：
> - `DEEPSEEK_API_KEY`
> - `DEEPSEEK_BASE_URL`（默认 `https://api.deepseek.com`）
> - `DEEPSEEK_CHAT_MODEL`（默认 `deepseek-chat`）
> - `DEEPSEEK_VISION_MODEL`（默认 `deepseek-chat`，若使用独立多模态模型名可在此覆盖）

---

### 2. 在微信云开发控制台创建 6 个数据库集合
打开 **微信云开发控制台 → 数据库 → 添加集合**，创建以下 6 个集合（权限均选择默认的「仅创建者可读写」即可，私人专属小程序非常安全）：

1. `userProfile`（存设备档案、个人写作样本）
2. `techSessions`（存设备急救室历史排查会话）
3. `copywriterHistory`（存宠粉文案历史生成记录）
4. `treeholeMessages`（存专属树洞对话记录）
5. `treeholeMemories`（存自动提炼的长期树洞记忆）
6. `milestones`（存「一路走来」历程照片与寄语）

---

### 3. 发布为「微信体验版」给她长期使用
1. 在微信开发者工具右上角点击 **「上传」**，填写版本号（如 `2.0.0`）并上传代码；
2. 打开 [微信公众平台](https://mp.weixin.qq.com/) → **版本管理** → 将刚上传的开发版本设为 **体验版**；
3. 进入 **成员管理 → 体验成员**，添加她的微信号，将体验版二维码发给她；
4. 她扫码进入后，可点击右上角 `···` 选择 **「添加到我的小程序」**，即可长期像正式版一样顺畅使用（绕过个人主体 AI 对话/树洞备案审核限制，且后续你随时迭代秒生效）。

---

## 二、后续录入「一路走来」20+ 张历程照片的方法

1. 在 **云开发控制台 → 存储** 中新建文件夹（如 `milestones/`），上传每张照片的 **漫画图** 和 **原照**，复制对应的 `cloud://...` 文件 File ID；
2. 在 **云开发控制台 → 数据库 → `milestones`** 中添加记录（后期可随时修改 `caption` 补写那句话，无需改代码发版）：

```json
{
  "date": "2022-08-22",
  "year": "2022",
  "title": "第一场直播",
  "caption": "故事从这一天悄悄开始。",
  "comicFileId": "cloud://你的环境ID/milestones/01_comic.jpg",
  "originFileId": "cloud://你的环境ID/milestones/01_origin.jpg",
  "order": 1
}
```

> 在你录入第一条真实记录前，「一路走来」页面会自动展示 3 条内置示例预览，方便先体验计时器和柔光显影效果；一旦 `milestones` 集合有数据，示例会自动消失并呈现完整时光长卷。

---

## 三、专属动漫小人素材说明

所有 17 张透明底小人素材已精简优化并存放在 `assets/chibi/`（总体积仅约 245 KB，极速加载不占包空间）。

- **已由你的参考图独立 AI 生成（10 张）**：
  - `weather_hot_walk.png`（短袖小裙子慢走）
  - `weather_mild_walk.png`（长袖开衫慢走）
  - `weather_cool_walk.png`（卫衣慢走）
  - `weather_cold_walk.png`（羽绒服+格子围巾慢走）
  - `weather_wind_run_light.png`（大风压发小跑）
  - `weather_light_rain_hot.png`（短袖顶书包躲小雨）
  - `weather_light_rain_cool.png`（卫衣顶书包躲小雨）
  - `weather_night_bed.png`（晚 8 点后躺被窝玩手机）
  - `treehole_gentle.png`（温柔治愈·摸摸头）
  - `treehole_calm.png`（清醒安抚·捧热茶倾听）
- **因生图额度临时上限、已基于上述专属形象合成过渡的 7 张**（后续额度恢复或你想精修时，直接替换同名 PNG 即可零代码生效）：
  - `treehole_vent.png`（陪你吐槽·头顶火苗）
  - `weather_wind_run_warm.png`（凉天大风小跑）
  - `weather_rain_umbrella_light.png` / `weather_rain_umbrella_warm.png`（大雨撑伞慢走）
  - `weather_storm_umbrella.png`（狂风暴雨顶伞前行）
  - `weather_snow_walk.png` / `weather_snow_wind.png`（雪天漫步与顶雪前行）
