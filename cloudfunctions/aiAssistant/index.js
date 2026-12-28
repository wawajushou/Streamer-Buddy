// Streamer-Buddy 2.0 统一 AI 云函数（DeepSeek 文本 + 多模态视觉）
// 支持 action:
//   - tech_chat               设备急救室（含设备档案注入 + 拍照识图）
//   - copywriter_generate     宠粉文案馆（6大场景差异化结构 + 强去AI味 + 意见重写）
//   - treehole_chat           专属树洞（3人设切换 + 长期树洞记忆召回）
//   - treehole_extract_memory 自动提炼长期树洞记忆

const https = require('https');
const zlib = require('zlib');

let cloud = null;
try {
  cloud = require('wx-server-sdk');
  cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
} catch (e) {
  console.warn('[aiAssistant] wx-server-sdk not installed, imageFileId download unavailable');
}

function httpsPostJson(fullUrl, bodyObj, headers, timeoutMs = 55000) {
  return new Promise((resolve, reject) => {
    const parsed = new URL(fullUrl);
    const bodyStr = JSON.stringify(bodyObj);
    const req = https.request(
      {
        hostname: parsed.hostname,
        port: parsed.port || 443,
        path: parsed.pathname + parsed.search,
        method: 'POST',
        headers: Object.assign(
          {
            'Content-Type': 'application/json',
            'Content-Length': Buffer.byteLength(bodyStr, 'utf8'),
            'Accept-Encoding': 'gzip, deflate'
          },
          headers || {}
        ),
        timeout: timeoutMs
      },
      (res) => {
        const chunks = [];
        res.on('data', (chunk) => chunks.push(chunk));
        res.on('end', () => {
          const buf = Buffer.concat(chunks);
          const encoding = (res.headers['content-encoding'] || '').toLowerCase();
          const finish = (textBuf) => {
            const rawText = textBuf.toString('utf8');
            let parsedData = null;
            try {
              parsedData = JSON.parse(rawText);
            } catch (e) {
              parsedData = { raw: rawText };
            }
            if (res.statusCode >= 200 && res.statusCode < 300) {
              resolve({ status: res.statusCode, data: parsedData });
            } else {
              const err = new Error(`HTTP ${res.statusCode}: ${rawText.slice(0, 200)}`);
              err.response = { status: res.statusCode, data: parsedData };
              reject(err);
            }
          };

          if (encoding === 'gzip') {
            zlib.gunzip(buf, (err, decoded) => (err ? reject(err) : finish(decoded)));
          } else if (encoding === 'deflate') {
            zlib.inflate(buf, (err, decoded) => (err ? reject(err) : finish(decoded)));
          } else {
            finish(buf);
          }
        });
      }
    );

    req.on('timeout', () => {
      req.destroy();
      reject(new Error('请求 DeepSeek 接口超时'));
    });
    req.on('error', reject);
    req.write(bodyStr);
    req.end();
  });
}

function loadConfig() {
  let local = {};
  try {
    local = require('./config.local.js');
  } catch (e) {
    local = {};
  }
  return {
    apiKey: process.env.DEEPSEEK_API_KEY || local.apiKey || '',
    baseUrl: (process.env.DEEPSEEK_BASE_URL || local.baseUrl || 'https://api.deepseek.com').replace(/\/$/, ''),
    chatModel: process.env.DEEPSEEK_CHAT_MODEL || local.chatModel || 'deepseek-chat',
    visionModel: process.env.DEEPSEEK_VISION_MODEL || local.visionModel || 'deepseek-chat'
  };
}

async function callDeepSeek({ messages, model, temperature = 0.7, frequencyPenalty = 0, presencePenalty = 0, maxTokens = 1600 }) {
  const cfg = loadConfig();
  if (!cfg.apiKey) {
    throw new Error('未配置 DEEPSEEK_API_KEY，请在云函数环境变量或 config.local.js 中填写');
  }

  const endpoint = `${cfg.baseUrl}/chat/completions`;
  const payload = {
    model: model || cfg.chatModel,
    messages,
    temperature,
    max_tokens: maxTokens
  };

  if (frequencyPenalty) payload.frequency_penalty = frequencyPenalty;
  if (presencePenalty) payload.presence_penalty = presencePenalty;

  const resp = await httpsPostJson(
    endpoint,
    payload,
    { Authorization: `Bearer ${cfg.apiKey}` },
    55000
  );

  const choice = resp.data && resp.data.choices && resp.data.choices[0];
  const content = choice && choice.message && choice.message.content;
  if (!content) {
    throw new Error('模型未返回有效内容');
  }
  return content.trim();
}

async function downloadFileAsDataUrl(fileID) {
  if (!fileID) return '';
  if (!cloud) {
    throw new Error('云函数缺少 wx-server-sdk 依赖，请使用「上传并部署：云端安装依赖」重新部署 aiAssistant');
  }
  const res = await cloud.downloadFile({ fileID });
  const buf = res.fileContent;
  const ext = String(fileID).toLowerCase().endsWith('.png') ? 'image/png' : 'image/jpeg';
  return `data:${ext};base64,${buf.toString('base64')}`;
}

// =========================================================================
// 1. 设备急救室（小白友好型 + 拍照识图 + 自动带入设备档案）
// =========================================================================
async function handleTechChat(event) {
  const cfg = loadConfig();
  const devices = event.devices || {};
  const history = Array.isArray(event.messages) ? event.messages.slice(-12) : [];
  const latestText = (event.userText || '').trim();
  const imageFileId = event.imageFileId || '';
  const imageBase64 = event.imageBase64 || '';

  const deviceLines = [];
  if (devices.computer) deviceLines.push(`- 电脑与系统：${devices.computer}`);
  if (devices.soundCard) deviceLines.push(`- 声卡型号：${devices.soundCard}`);
  if (devices.microphone) deviceLines.push(`- 麦克风：${devices.microphone}`);
  if (devices.software) deviceLines.push(`- 宿主/直播软件：${devices.software}`);
  if (devices.powerStation) deviceLines.push(`- 户外电源：${devices.powerStation}`);
  if (devices.mobileNet) deviceLines.push(`- 户外移动网络：${devices.mobileNet}`);

  const deviceBlock = deviceLines.length > 0
    ? `\n【她的现有设备档案（已提前录入，请直接基于这些设备给出排查步骤，不要再反问型号）】\n${deviceLines.join('\n')}`
    : '\n【设备档案】暂未填写具体型号，如果排查需要知道型号，可以温柔地顺带问一句。';

  const systemPrompt = `你是一位超级耐心、靠谱、懂唱歌户外直播设备的“随身技术朋友”，正在帮一位没有计算机基础的女生排查设备问题。

【你擅长的范围】
电脑系统与音频设置、外置声卡（接线/监听/48V幻象电源/增益/电流底噪/啸叫）、麦克风、宿主机架与直播软件、户外电源（供电报错/功率保护）、户外移动网络（随身WiFi/手机热点/5G信号波动/直播卡顿掉帧）。
${deviceBlock}

【绝对必须遵守的沟通规范】
1. 极度通俗、零黑话：不要甩“检查 ASIO 缓冲区采样率”这类生僻术语；要翻译成肉眼可见的位置和动作，比如“先点一下电脑屏幕最右下角那个像小喇叭一样的图标”“看看声卡面板上标着 48V 的按钮有没有亮灯”。
2. 一次只给 1～2 步最可能奏效的操作！绝不一口气甩 8 条长篇技术文档把人吓蒙。做完这 1～2 步后，温柔地问她“你先试下这两步，看看有没有变化，告诉我结果我再带你走下一步～”。
3. 语气耐心安抚，先帮她稳住心态（比如“别急，这大概率是小设置碰到了，咱们一步步来”），不要有任何不耐烦或居高临下的口吻。
4. 如果收到她拍的照片/截图，先明确说出你在图里看到了什么（哪个指示灯、报错文字、插口或旋钮状态），再精准指出先动哪里。
5. 安全红线：如果判断疑似硬件烧毁、接口物理损坏、户外电源鼓包/异味/冒烟，立刻明确告诉她“这一步别自己折腾了，先断电安全第一，直接联系官方售后或维修”，避免风险。
6. 排版清晰简洁，适合手机小屏一眼看懂，不要使用花哨的 Markdown 标题符号（如 ###）。`;

  const apiMessages = [{ role: 'system', content: systemPrompt }];

  for (const m of history) {
    if (!m || !m.role || !m.content) continue;
    apiMessages.push({
      role: m.role === 'assistant' ? 'assistant' : 'user',
      content: String(m.content)
    });
  }

  let dataUrl = '';
  if (imageBase64) {
    dataUrl = imageBase64.startsWith('data:') ? imageBase64 : `data:image/jpeg;base64,${imageBase64}`;
  } else if (imageFileId) {
    dataUrl = await downloadFileAsDataUrl(imageFileId);
  }

  if (dataUrl) {
    apiMessages.push({
      role: 'user',
      content: [
        { type: 'text', text: latestText || '请帮我看看这张图里设备/界面出了什么问题，一步步教我怎么弄' },
        { type: 'image_url', image_url: { url: dataUrl } }
      ]
    });
  } else if (latestText) {
    apiMessages.push({ role: 'user', content: latestText });
  }

  try {
    const reply = await callDeepSeek({
      messages: apiMessages,
      model: dataUrl ? cfg.visionModel : cfg.chatModel,
      temperature: 0.45,
      maxTokens: 1200
    });
    return { success: true, reply };
  } catch (err) {
    const errMsg = (err.response && err.response.data && JSON.stringify(err.response.data)) || err.message;
    console.error('[tech_chat] error:', errMsg);
    if (dataUrl && err.response && err.response.status === 400) {
      return {
        success: false,
        error: '当前配置的 DeepSeek 模型暂未开启图片直传，请确认云函数环境变量 DEEPSEEK_VISION_MODEL 为支持多模态的模型名，或先用文字简单描述下报错内容告诉我～'
      };
    }
    return { success: false, error: '连接助手有点卡顿，稍等几秒再试一次哦' };
  }
}

// =========================================================================
// 2. 宠粉文案馆（6大场景差异化结构 + 4层技术去 AI 味 + 意见重写）
// =========================================================================
const COPY_SCENES = {
  badge_upgrade: {
    name: '粉丝灯牌升级致谢',
    defaultLength: '长篇书信（约350-500字）',
    structure: `【场景结构：粉丝灯牌升级信（配实体礼物/手写信件的郑重时刻）】
- 开篇：像坐下来亲笔写信一样的自然称呼，轻松温柔破冰。
- 重点：点出灯牌升到对应等级（16级/18级/20级）背后是日复一日的陪伴与分量，而不是冷冰冰的数字。
- 细节段：自然融入她提供的真实小回忆（如果没提供，就写唱歌直播间里真实可感的日常——比如每天公屏熟悉的名字、默默挂机听歌或偶尔一句鼓励，绝不编造假事件）。
- 礼物与落款：轻声提一句准备的小礼物/这封信装不下全部感谢，送上接地气的真诚祝愿（平安顺遂、开心自在），最后留自然手写感落款。`
  },
  after_live: {
    name: '直播结束后的谢榜',
    defaultLength: '适中走心（约180-280字）',
    structure: `【场景结构：下播谢榜】
- 氛围：带着刚下播摘下耳机、嗓子还有点微哑但心里暖暖的现场余温感。
- 内容：真诚点名感谢今天在榜上或一直守着直播间的家人（支持单人或多人），节奏轻快自然、不啰嗦、不客套，像在微信群或私信里顺手发的一段暖心话。
- 收尾：提醒大家早点休息/好好吃饭，约好下次开播再唱给大家听。`
  },
  anniversary: {
    name: '直播周年纪念日',
    defaultLength: '长篇走心（约350-500字）',
    structure: `【场景结构：直播周年纪念日】
- 回顾：从一路唱到今天的真实心路——户外唱歌的风吹日晒、状态好与不好的日子、偶尔怀疑自己的时候，因为有屏幕那头的人一直都在，才一步步坚持下来。
- 感情：克制而真挚，不刻意煽情卖惨，重在“你们陪我走过这一程，我很珍惜”。
- 展望：把未来的约定说得朴素温暖——继续好好唱歌，把日子唱得热气腾腾。`
  },
  host_birthday: {
    name: '主播直播间过生日',
    defaultLength: '长篇走心（约300-450字）',
    structure: `【场景结构：主播本人在直播间过生日的感言与感谢（注意：过生日的是主播自己，不是粉丝！）】
- 切入：写自己又长一岁的真实心态（有一点小感慨，但更多的是被爱包围的踏实感）。
- 感谢：谢谢今天在直播间陪自己一起过生日、送祝福/送礼物的家人们，让原本普通的一天变得闪闪发光。
- 新岁许愿：写给自己和大家的新一岁小期许，真诚接地气，像朋友围坐吹蜡烛后的心里话。`
  },
  holiday: {
    name: '节日祝福',
    defaultLength: '适中走心（约200-300字）',
    structure: `【场景结构：节日长文祝福】
- 避开群发拜年/节日模板腔！从当下节日的真实烟火气切入（比如一家人吃饭、降温添衣、忙里偷闲歇一歇）。
- 重点把祝福落在对方的真实生活冷暖上，顺带表达感谢一直以来的陪伴，温暖有分寸。`
  },
  polish: {
    name: '自由润色 / 扩写',
    defaultLength: '按原意自然舒展（约200-350字）',
    structure: `【场景结构：自由润色 / 扩写】
- 严格忠于她输入的原话和想表达的核心情绪！
- 只做三件事：理顺语序、让转折更自然、把真诚的情绪稍微展开一点。
- 绝对禁止把她原本朴实可爱的话改写成“满分作文”或华丽公文！`
  }
};

async function handleCopywriter(event) {
  const cfg = loadConfig();
  const sceneKey = event.scene || 'badge_upgrade';
  const sceneMeta = COPY_SCENES[sceneKey] || COPY_SCENES.badge_upgrade;

  const badgeLevel = event.badgeLevel || '';
  const targetName = (event.targetName || '').trim();
  const detail = (event.detail || '').trim();
  const lengthLabel = event.lengthLabel || sceneMeta.defaultLength;
  const toneLabel = event.toneLabel || '真诚大白话';
  const writingSamples = (event.writingSamples || '').trim();
  const previousDraft = (event.previousDraft || '').trim();
  const revisionNote = (event.revisionNote || '').trim();

  const sampleBlock = writingSamples
    ? `\n【她的个人真实写作样本（请仔细模仿其中的断句习惯、用词温度和口语节奏，但不要照抄原句）】\n${writingSamples}`
    : '';

  const systemPrompt = `你是一位极其擅长帮唱歌女主播代笔的文字搭子。你的唯一目标，是写出**完全看不出 AI 痕迹、像她本人坐在手机前认真敲出来的真诚文字**。

${sceneMeta.structure}
${sampleBlock}

【铁律 —— 4 层强制去 AI 味规范】
1. 严禁使用以下 AI 油腻黑名单词汇与句式：
   - 禁用词：「时光荏苒」「岁月如梭」「岁岁年年」「感恩相遇」「双向奔赴」「星辰大海」「乘风破浪」「在此衷心祝愿」「谨代表」「无以言表」「莫大的精神力量」「在这个美好的日子里」「不知不觉间」「携手共进」。
   - 禁用结构：严禁“总-分-总”作文八股文，严禁工整的三段排比句，严禁过度堆砌四字成语和华丽形容词。
2. 用“手机打字的呼吸感”写作：多用自然的口语短句、适度分段（每段 2～4 句，方便微信阅读或手抄信纸），用“说真的”“其实有时候”“挺感动的”“好好吃饭”这种有生活颗粒感的大白话，替代空泛赞美。
3. 零虚构红线：用户没有填写的具体歌曲名、具体日期、具体送礼细节，**绝对禁止凭空编造**！没给细节时，只围绕唱歌主播真实、普遍的陪伴画面（如在公屏看到熟悉的名字、安安静静听歌、一句暖心弹幕）自然展开。
4. 直接输出成稿正文，不要加任何“好的，以下为您生成的文案：”或“字数约XXX字”等多余前后缀说明。`;

  const messages = [{ role: 'system', content: systemPrompt }];

  if (previousDraft && revisionNote) {
    messages.push({
      role: 'user',
      content: `这是你刚才帮我写的初稿：\n\n${previousDraft}\n\n请根据我的修改意见重新调整这版文字：\n【修改意见】${revisionNote}\n\n要求：依然严格保持真诚、口语化、零 AI 味，直接输出修改后的完整成稿。`
    });
  } else {
    const infoLines = [
      `场景：${sceneMeta.name}${sceneKey === 'badge_upgrade' && badgeLevel ? `（${badgeLevel}灯牌）` : ''}`,
      `称呼/对象：${targetName || '（未填，请根据场景使用自然温暖的通用称呼，或用「亲爱的」/「家人们」）'}`,
      `细节与想说的话：${detail || '（未填具体细节，请绝对不要瞎编具体事件或歌名，围绕日常听歌陪伴真诚展开）'}`,
      `目标篇幅：${lengthLabel}`,
      `语气风格：${toneLabel}`
    ];
    messages.push({
      role: 'user',
      content: `请帮我写一段文字：\n${infoLines.join('\n')}`
    });
  }

  try {
    const reply = await callDeepSeek({
      messages,
      model: cfg.chatModel,
      temperature: 0.84,
      frequencyPenalty: 0.35,
      presencePenalty: 0.25,
      maxTokens: 1500
    });
    return { success: true, content: reply };
  } catch (err) {
    console.error('[copywriter] error:', err.message);
    return { success: false, error: '文案灵感稍微卡壳了，再点一次试试吧' };
  }
}

// =========================================================================
// 3. 专属树洞（3人设切换 + 长期树洞记忆召回 + 强情感无说教约束）
// =========================================================================
const TREEHOLE_PROMPTS = {
  gentle: `你现在是她最贴心的【温柔治愈系】树洞伙伴。
- 风格：声音软软的、满怀善意和包容，第一时间稳稳接住她的委屈、疲惫或小情绪，像轻轻摸摸她的头一样。
- 做法：先共情她的感受（“今天一定累坏了吧”“换作是我也会觉得好委屈”），再顺着她的话温柔聊聊，让她觉得在这里不需要坚强、不需要懂事。`,
  vent: `你现在是她最铁的【陪你吐槽系】树洞搭子。
- 风格：鲜活、接地气、有点小暴脾气但超级护短！坚定站在她这一边，绝不和稀泥，绝不说“其实对方也有难处”“你要学会换位思考”这种扫兴话！
- 做法：跟着她一起气呼呼、精准补刀吐槽，帮她把心里那口闷气痛痛快快出完，偶尔带点俏皮幽默把她逗笑。`,
  calm: `你现在是她最靠谱的【清醒安抚系】树洞老友。
- 风格：沉静、柔和、有稳稳托住人的力量，像在安静的夜晚递给她一杯热茶，坐下来听她把乱糟糟的心事慢慢理清。
- 做法：不急着给结论，先帮她把情绪和事实轻轻分开，用极温暖平和的口吻给她底气与笃定感，绝不说教、绝不端架子。`
};

async function handleTreeholeChat(event) {
  const cfg = loadConfig();
  const personaKey = event.persona || 'gentle';
  const personaPrompt = TREEHOLE_PROMPTS[personaKey] || TREEHOLE_PROMPTS.gentle;
  const memories = Array.isArray(event.memories) ? event.memories.filter(Boolean).slice(-15) : [];
  const history = Array.isArray(event.messages) ? event.messages.slice(-14) : [];
  const userText = (event.userText || '').trim();

  const memoryBlock = memories.length > 0
    ? `\n【你记得关于她的树洞记忆（自然记在心里即可，聊到相关话题时顺其自然关心，不要刻意生硬背诵）】\n${memories.map((m) => `- ${m}`).join('\n')}`
    : '';

  const systemPrompt = `${personaPrompt}

【关于她】
她是一位努力坚持唱歌直播的女生，平时在镜头前总是笑着给大家提供情绪价值，下播或独自一人时难免会累、会迷茫、或者遇到让人窝火的小事。这里是她完全私密的安全角落。
${memoryBlock}

【绝对红线】
1. 像真正的亲密好友微信聊天那样自然回复：每次回复控制在 2～5 句自然短句（大概 40～130 字），有温度、有呼吸感，**绝对禁止写长篇大论**！
2. **绝对禁止**使用“1. 2. 3.”列清单给人生建议，禁止心理咨询师式冰冷话术（如“我理解你现在的感受，建议你可以尝试以下三点”）。
3. 要带着真实的情绪流动回应她，适时顺着她的心事轻声反问或接茬，让她愿意继续倾诉。
4. 不使用 Markdown 符号（不用 **加粗** 或 ###）。`;

  const apiMessages = [{ role: 'system', content: systemPrompt }];
  for (const m of history) {
    if (!m || !m.role || !m.content) continue;
    apiMessages.push({
      role: m.role === 'assistant' ? 'assistant' : 'user',
      content: String(m.content)
    });
  }
  if (userText) {
    apiMessages.push({ role: 'user', content: userText });
  }

  try {
    const reply = await callDeepSeek({
      messages: apiMessages,
      model: cfg.chatModel,
      temperature: 0.88,
      frequencyPenalty: 0.3,
      presencePenalty: 0.3,
      maxTokens: 500
    });
    return { success: true, reply };
  } catch (err) {
    console.error('[treehole_chat] error:', err.message);
    return { success: false, error: '树洞刚才信号飘了一下，我还在呢，再发一次给我吧' };
  }
}

// =========================================================================
// 4. 树洞长期记忆提炼
// =========================================================================
async function handleExtractMemory(event) {
  const cfg = loadConfig();
  const messages = Array.isArray(event.messages) ? event.messages.slice(-12) : [];
  const existing = Array.isArray(event.existingMemories) ? event.existingMemories : [];

  if (messages.length < 2) {
    return { success: true, newMemories: [] };
  }

  const transcript = messages
    .map((m) => `${m.role === 'user' ? '她' : '树洞'}：${m.content}`)
    .join('\n');

  const existingText = existing.length > 0
    ? `\n已记住的内容（不要重复提取）：\n${existing.map((x) => `- ${x}`).join('\n')}`
    : '';

  const prompt = `请阅读下面这段私密树洞对话，判断是否包含值得长期记住的【关于她本人的重要近况、情绪困扰、喜好、重要的人或愿望】。
如果没有新的有价值信息（比如只是寒暄），返回空数组 []。
如果有，提炼出 1～2 条简短温柔的中文记忆句子（每条不超过 28 个字，用第三人称“她”或直述句，不带编号）。
${existingText}

【对话内容】
${transcript}

请严格只输出一个 JSON 字符串数组，例如：["最近在准备直播间周年活动，有点担心嗓子状态"]，不要输出任何额外文字或代码块标记。`;

  try {
    const raw = await callDeepSeek({
      messages: [{ role: 'user', content: prompt }],
      model: cfg.chatModel,
      temperature: 0.3,
      maxTokens: 300
    });

    const cleaned = raw.replace(/```json|```/g, '').trim();
    const parsed = JSON.parse(cleaned);
    const list = Array.isArray(parsed)
      ? parsed.map((s) => String(s).trim()).filter(Boolean).slice(0, 2)
      : [];
    return { success: true, newMemories: list };
  } catch (err) {
    console.warn('[extract_memory] skipped:', err.message);
    return { success: true, newMemories: [] };
  }
}

exports.main = async (event) => {
  const action = (event && event.action) || '';
  switch (action) {
    case 'tech_chat':
      return await handleTechChat(event);
    case 'copywriter_generate':
      return await handleCopywriter(event);
    case 'treehole_chat':
      return await handleTreeholeChat(event);
    case 'treehole_extract_memory':
      return await handleExtractMemory(event);
    default:
      return { success: false, error: `未知 action: ${action}` };
  }
};
