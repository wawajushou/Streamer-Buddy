// 动漫小人视觉状态机与素材注册表
// 如后续上传至微信云存储，只需在 CLOUD_OVERRIDES 中填入对应 cloud:// fileID 即可无缝覆盖

const CLOUD_OVERRIDES = {
  // 例如：weather_hot_walk: 'cloud://xxx/chibi/weather_hot_walk.png'
};

const LOCAL_ASSETS = {
  // 白天晴/多云悠闲慢走（4档温度穿搭）
  weather_hot_walk: '/assets/chibi/weather_hot_walk.png',
  weather_mild_walk: '/assets/chibi/weather_mild_walk.png',
  weather_cool_walk: '/assets/chibi/weather_cool_walk.png',
  weather_cold_walk: '/assets/chibi/weather_cold_walk.png',

  // 白天大风（顶风小跑）
  weather_wind_run_light: '/assets/chibi/weather_wind_run_light.png',

  // 白天小雨（顶着书包小跑躲雨）
  weather_light_rain_hot: '/assets/chibi/weather_light_rain_hot.png',
  weather_light_rain_cool: '/assets/chibi/weather_light_rain_cool.png',

  // 白天中大雨 + 小风（撑雨伞慢慢走）
  weather_rain_umbrella_light: '/assets/chibi/weather_rain_umbrella_light.png',
  weather_rain_umbrella_warm: '/assets/chibi/weather_rain_umbrella_warm.png',

  // 白天中大雨 + 大风（往前顶着雨伞艰难前行）
  weather_storm_umbrella: '/assets/chibi/weather_storm_umbrella.png',

  // 白天下雪（外地城市雪天适配）
  weather_snow_walk: '/assets/chibi/weather_snow_walk.png',
  weather_snow_wind: '/assets/chibi/weather_snow_wind.png',

  // 夜间（20:00 后躺在床上玩手机）
  weather_night_bed: '/assets/chibi/weather_night_bed.png',

  // 专属树洞 3 种人设形象
  treehole_gentle: '/assets/chibi/treehole_gentle.png',
  treehole_vent: '/assets/chibi/treehole_vent.png',
  treehole_calm: '/assets/chibi/treehole_calm.png',

  // 助手页一级入口专属形象
  assistant_tech: '/assets/chibi/assistant_tech.png',
  assistant_copy: '/assets/chibi/assistant_copy.png'
};

function getAssetUrl(key) {
  return CLOUD_OVERRIDES[key] || LOCAL_ASSETS[key] || LOCAL_ASSETS.weather_mild_walk;
}

// 解析当前实时天气 + 时间段 -> 完整的场景、动作、特效与吐槽气泡配置
function resolveWeatherScene(weather, customHour) {
  const now = new Date();
  const hour = typeof customHour === 'number' ? customHour : now.getHours();
  const isNight = hour >= 20 || hour < 6;

  const desc = (weather && weather.desc) || '多云';
  const temp = typeof (weather && weather.temp) === 'number' ? weather.temp : 18;
  const windScale = (weather && weather.windScaleNum) || 2;
  const precip = (weather && weather.precip) || 0;

  const isSnow = desc.includes('雪');
  const isHeavyRain =
    desc.includes('大雨') ||
    desc.includes('暴雨') ||
    desc.includes('中雨') ||
    desc.includes('雷阵雨') ||
    precip >= 2.5;
  const isLightRain = !isHeavyRain && (desc.includes('雨') || precip > 0);
  const isSunny = desc.includes('晴') && !desc.includes('多云') && !desc.includes('阴');
  const isCloudy = !isSnow && !isHeavyRain && !isLightRain && !isSunny;
  const isStrongWind = windScale >= 4;

  // === 1. 夜间模式（20:00 - 次日 05:59）：躺在床上玩手机 + 动态窗外天气 ===
  if (isNight) {
    let nightWindow = 'moon';
    let nightLabel = '晚安时光 · 窗外月色正好';
    let bubbles = [
      '今天辛苦啦，躺被窝刷会儿手机就早点睡哦～',
      '窗外月亮挂起来啦，明天也要元气满满 ✨',
      '忙完一天窝在床上，才是最治愈的时刻呀'
    ];

    if (isSnow) {
      nightWindow = 'snow';
      nightLabel = '晚安时光 · 窗外飘着雪花';
      bubbles = [
        '窗外在下雪耶，被窝里暖呼呼的最幸福了 ❄️',
        '下雪的夜晚好安静，盖好被子别着凉呀～',
        '听着外面的落雪声，今晚一定能睡个好觉'
      ];
    } else if (isHeavyRain || isLightRain) {
      nightWindow = 'rain';
      nightLabel = '晚安时光 · 窗外雨滴轻敲';
      bubbles = [
        '外面下雨把月亮挡住啦，窝被窝听雨声好助眠～',
        '幸好已经收工回家躺平啦，听着雨声刷手机太舒服了',
        '雨天就适合关掉闹钟…算了明天还要早起，早点睡吧'
      ];
    } else if (isCloudy) {
      nightWindow = 'cloudy_moon';
      nightLabel = '晚安时光 · 轻云伴月';
      bubbles = [
        '云朵飘来飘去挡了半边月亮，今晚好好歇一歇～',
        '别刷太晚啦，嗓子和眼睛都要休息哦',
        '今天的歌都唱得很棒，给自己点个赞再睡！'
      ];
    }

    return {
      isNight: true,
      nightWindow,
      skyTheme: isSnow ? 'night-snow' : (isHeavyRain || isLightRain ? 'night-rain' : 'night-clear'),
      spriteKey: 'weather_night_bed',
      spriteUrl: getAssetUrl('weather_night_bed'),
      motionClass: 'motion-bed-cozy',
      sceneBadge: nightLabel,
      showSun: false,
      showCloud: false,
      showRain: false,
      showSnow: false,
      showWind: false,
      rainSlant: false,
      bubbles
    };
  }

  // === 2. 白天模式（06:00 - 19:59）：温度决定穿搭 + 天气与风速决定动作 ===
  let tempTier = 'mild';
  let outfitHint = '长袖薄衫';
  if (temp >= 25) {
    tempTier = 'hot';
    outfitHint = '短袖小裙子';
  } else if (temp >= 18) {
    tempTier = 'mild';
    outfitHint = '舒适长袖';
  } else if (temp >= 11) {
    tempTier = 'cool';
    outfitHint = '暖暖卫衣';
  } else {
    tempTier = 'cold';
    outfitHint = '羽绒服围巾';
  }

  let spriteKey = 'weather_mild_walk';
  let motionClass = 'motion-walk-gentle';
  let skyTheme = isSunny ? 'day-sunny' : 'day-cloudy';
  let sceneBadge = `${outfitHint} · 悠闲出门`;
  let bubbles = [];

  if (isSnow) {
    skyTheme = 'day-snow';
    if (isStrongWind || desc.includes('大雪') || desc.includes('暴雪')) {
      spriteKey = 'weather_snow_wind';
      motionClass = 'motion-storm-push';
      sceneBadge = '羽绒服护体 · 顶雪前行';
      bubbles = [
        '哇风雪好大！快裹紧围巾别冻着小脸啦 ❄️',
        '这雪下得太认真了，出门一定要注意防滑哦',
        '寒风吹得眼睛都快睁不开啦，保护好嗓子！'
      ];
    } else {
      spriteKey = 'weather_snow_walk';
      motionClass = 'motion-walk-gentle';
      sceneBadge = '羽绒服围巾 · 漫步接雪花';
      bubbles = [
        '下雪啦下雪啦！伸手接一片小雪花 ❄️',
        '雪天配热奶茶，今天的心情也跟着软绵绵的～',
        '注意保暖哦，穿暖和了才能唱出好听的歌！'
      ];
    }
  } else if (isHeavyRain && isStrongWind) {
    skyTheme = 'day-storm';
    spriteKey = 'weather_storm_umbrella';
    motionClass = 'motion-storm-push';
    sceneBadge = '狂风暴雨 · 顶伞艰难前行';
    bubbles = [
      '雨伞都要被吹翻啦！这种天气还是别硬撑户外了！',
      '风好大雨好急，往前走一步都费劲，注意安全呀',
      '今天老天爷脾气有点大，设备千万别淋湿啦！'
    ];
  } else if (isHeavyRain) {
    skyTheme = 'day-rain';
    spriteKey = (tempTier === 'hot' || tempTier === 'mild')
      ? 'weather_rain_umbrella_light'
      : 'weather_rain_umbrella_warm';
    motionClass = 'motion-walk-umbrella';
    sceneBadge = `${outfitHint} · 撑伞慢慢走`;
    bubbles = [
      '雨下得不小，稳稳撑着伞慢慢走不着急～',
      '听着雨滴打在伞面上的声音，好像天然伴奏呀 ☔',
      '地面有点滑，出门记得保护好声卡和设备哦'
    ];
  } else if (isLightRain) {
    skyTheme = 'day-rain';
    spriteKey = temp >= 20 ? 'weather_light_rain_hot' : 'weather_light_rain_cool';
    motionClass = 'motion-run-brisk';
    sceneBadge = `${outfitHint} · 顶书包小跑躲雨`;
    bubbles = [
      '哎呀飘小雨啦！先把书包顶头上小跑两步～',
      '毛毛雨来得猝不及防，快找个屋檐躲一躲！',
      '虽然只是小雨，头发和话筒可不能淋湿呀'
    ];
  } else if (isStrongWind) {
    skyTheme = isSunny ? 'day-sunny' : 'day-cloudy';
    // 严格遵守“温度决定穿搭”：大风天绝不让冷天穿裙子
    if (tempTier === 'cold') {
      spriteKey = 'weather_cold_walk';
    } else if (tempTier === 'cool') {
      spriteKey = 'weather_cool_walk';
    } else {
      spriteKey = 'weather_wind_run_light';
    }
    motionClass = 'motion-run-wind';
    sceneBadge = `${outfitHint} · 顶风小跑`;
    bubbles = [
      '风好大呀！我的刘海和丸子头快保不住啦～',
      '风速有点猛，户外唱歌记得套好防风罩护嗓子！',
      '吹得我都跑起来了，迎风前进冲呀 💨'
    ];
  } else {
    // 晴 / 多云 / 阴 + 微风：按 4 档温度匹配穿搭
    spriteKey = `weather_${tempTier}_walk`;
    motionClass = 'motion-walk-gentle';
    if (tempTier === 'hot') {
      sceneBadge = '短袖小裙子 · 轻快漫步';
      bubbles = [
        '今天挺暖和的，短袖小裙子安排！别忘了涂防晒哦 ☀️',
        '阳光亮晶晶的，记得多喝温水润润嗓子～',
        '轻装出门心情都跟着变轻快啦！'
      ];
    } else if (tempTier === 'mild') {
      sceneBadge = '舒适长袖 · 悠闲散步';
      bubbles = [
        '这个温度简直太舒服啦，不冷不热刚刚好 ✨',
        '微风轻轻吹，今天一定是个适合唱歌的好天气！',
        '穿上舒服的长袖，慢悠悠出发去开播咯～'
      ];
    } else if (tempTier === 'cool') {
      sceneBadge = '暖暖卫衣 · 惬意出门';
      bubbles = [
        '有点小凉意，套上卫衣把手揣兜里最舒服啦～',
        '早晚温差大，脖子别吹凉了保护好嗓子哦',
        '凉爽的微风吹过来，整个人都清醒了！'
      ];
    } else {
      sceneBadge = '羽绒服围巾 · 暖呼呼出门';
      bubbles = [
        '今天好冷呀！羽绒服和格子围巾全副武装 🧣',
        '冷空气来袭，一定戴好围巾暖暖嗓子再开口哦',
        '虽然天冷，但唱歌的时候心里是热乎乎的！'
      ];
    }
  }

  return {
    isNight: false,
    nightWindow: '',
    skyTheme,
    spriteKey,
    spriteUrl: getAssetUrl(spriteKey),
    motionClass,
    sceneBadge,
    showSun: isSunny,
    showCloud: isCloudy || isLightRain || isHeavyRain || isSnow,
    showRain: isLightRain || isHeavyRain,
    rainHeavy: isHeavyRain,
    rainSlant: isStrongWind,
    showSnow: isSnow,
    showWind: isStrongWind,
    bubbles
  };
}

module.exports = {
  getAssetUrl,
  resolveWeatherScene,
  TREEHOLE_PERSONAS: [
    {
      key: 'gentle',
      name: '温柔治愈',
      shortName: '温柔',
      desc: '先接住你的委屈与疲惫，给你轻轻摸摸头',
      greeting: '回来啦？今天不管发生什么，在这里都可以把紧绷的弦松一松。想说什么都可以，我慢慢听着。',
      spriteUrl: getAssetUrl('treehole_gentle')
    },
    {
      key: 'vent',
      name: '陪你吐槽',
      shortName: '吐槽',
      desc: '绝不和稀泥，站在你这边一起把气出完',
      greeting: '谁惹我们不开心啦？快展开说说！今天咱不讲大道理，我就负责站你这边一起气呼呼！',
      spriteUrl: getAssetUrl('treehole_vent')
    },
    {
      key: 'calm',
      name: '清醒安抚',
      shortName: '安抚',
      desc: '捧杯热茶坐下来，陪你一点点把思绪捋顺',
      greeting: '先深呼吸喝口热的，别急。心里乱成一团的时候，说出来就会清楚一半，我陪你慢慢理。',
      spriteUrl: getAssetUrl('treehole_calm')
    }
  ]
};
