// 实时天气与城市搜索云函数（v2.2 - 纯 Node 原生零依赖，无需 node_modules）
// 默认位置：云南省昆明市西山区（101290116）

const https = require('https');
const zlib = require('zlib');

const QWEATHER_CONFIG = {
  apiKey: process.env.QWEATHER_API_KEY || 'd40225e84b584a14b1d322b1b746e167',
  apiHost: process.env.QWEATHER_API_HOST || 'nb5hv6ptk8.re.qweatherapi.com',
  defaultLocationId: '101290116',
  defaultLocationName: '昆明 · 西山区'
};

// 轻量原生 HTTPS GET（自动解压 gzip / deflate / br）
function httpsGetJson(url, timeoutMs = 8000) {
  return new Promise((resolve, reject) => {
    const req = https.get(
      url,
      {
        headers: {
          'Accept-Encoding': 'gzip, deflate',
          'User-Agent': 'StreamerBuddy/2.0'
        },
        timeout: timeoutMs
      },
      (res) => {
        const chunks = [];
        res.on('data', (chunk) => chunks.push(chunk));
        res.on('end', () => {
          const buf = Buffer.concat(chunks);
          const encoding = (res.headers['content-encoding'] || '').toLowerCase();

          const finish = (textBuf) => {
            try {
              const json = JSON.parse(textBuf.toString('utf8'));
              resolve({ status: res.statusCode, data: json });
            } catch (e) {
              reject(new Error(`解析天气响应失败(${res.statusCode}): ${textBuf.toString('utf8').slice(0, 120)}`));
            }
          };

          if (encoding === 'gzip') {
            zlib.gunzip(buf, (err, decoded) => (err ? reject(err) : finish(decoded)));
          } else if (encoding === 'deflate') {
            zlib.inflate(buf, (err, decoded) => (err ? reject(err) : finish(decoded)));
          } else if (encoding === 'br' && zlib.brotliDecompress) {
            zlib.brotliDecompress(buf, (err, decoded) => (err ? reject(err) : finish(decoded)));
          } else {
            finish(buf);
          }
        });
      }
    );

    req.on('timeout', () => {
      req.destroy();
      reject(new Error('请求和风天气超时'));
    });
    req.on('error', reject);
  });
}

function buildUrl(path, params) {
  const qs = Object.keys(params)
    .map((k) => `${encodeURIComponent(k)}=${encodeURIComponent(params[k])}`)
    .join('&');
  return `https://${QWEATHER_CONFIG.apiHost}${path}?${qs}`;
}

exports.main = async (event) => {
  const action = (event && event.action) || 'now';

  try {
    if (action === 'search') {
      return await searchCity(event.keyword || '');
    }
    return await fetchRealtimeWeather(event || {});
  } catch (err) {
    console.error('[getWeather] error:', err && err.stack ? err.stack : err);
    return {
      success: false,
      error: (err && err.message) || '天气服务暂时不可用'
    };
  }
};

// 关键词搜索全国城市/区县
async function searchCity(keyword) {
  const q = String(keyword).trim();
  if (!q) {
    return { success: true, data: [] };
  }

  const url = buildUrl('/geo/v2/city/lookup', {
    location: q,
    range: 'cn',
    number: 12,
    key: QWEATHER_CONFIG.apiKey
  });

  const resp = await httpsGetJson(url, 8000);
  if (!resp.data || resp.data.code !== '200' || !Array.isArray(resp.data.location)) {
    return { success: true, data: [] };
  }

  const list = resp.data.location.map((item) => {
    const cityPart = item.adm2 && item.adm2 !== item.name ? `${item.adm2} · ${item.name}` : item.name;
    return {
      id: item.id,
      name: item.name,
      adm2: item.adm2 || '',
      adm1: item.adm1 || '',
      displayName: cityPart,
      subLabel: item.adm1 ? `${item.adm1}${item.adm2 && item.adm2 !== item.adm1 ? ' ' + item.adm2 : ''}` : ''
    };
  });

  return { success: true, data: list };
}

// 获取当前实时天气 + 紫外线指数（支持城市ID或经纬度 "lon,lat"）
async function fetchRealtimeWeather(event) {
  const locationParam = event.location || QWEATHER_CONFIG.defaultLocationId;
  let locationId = locationParam;
  let locationName = event.locationName || QWEATHER_CONFIG.defaultLocationName;
  if (locationId === QWEATHER_CONFIG.defaultLocationId && locationName === '海埂大坝') {
    locationName = QWEATHER_CONFIG.defaultLocationName;
  }

  // 若传入经纬度（GPS定位），先逆地理查询对应区县名与ID
  if (typeof locationParam === 'string' && locationParam.includes(',')) {
    try {
      const geoUrl = buildUrl('/geo/v2/city/lookup', {
        location: locationParam,
        number: 1,
        key: QWEATHER_CONFIG.apiKey
      });
      const geoResp = await httpsGetJson(geoUrl, 6000);
      if (geoResp.data && geoResp.data.code === '200' && geoResp.data.location && geoResp.data.location.length > 0) {
        const loc = geoResp.data.location[0];
        locationId = loc.id;
        locationName = loc.adm2 && loc.adm2 !== loc.name ? `${loc.adm2} · ${loc.name}` : loc.name;
      }
    } catch (e) {
      console.warn('[getWeather] geo lookup fallback:', e.message);
    }
  }

  const nowUrl = buildUrl('/v7/weather/now', {
    location: locationId,
    key: QWEATHER_CONFIG.apiKey
  });
  const uvUrl = buildUrl('/v7/indices/1d', {
    location: locationId,
    type: 5,
    key: QWEATHER_CONFIG.apiKey
  });

  const [nowResp, uvResp] = await Promise.all([
    httpsGetJson(nowUrl, 8000),
    httpsGetJson(uvUrl, 6000).catch(() => null)
  ]);

  if (!nowResp.data || nowResp.data.code !== '200' || !nowResp.data.now) {
    return {
      success: false,
      error: `和风实时天气接口返回异常(${nowResp.data ? nowResp.data.code : 'unknown'})`
    };
  }

  const now = nowResp.data.now;
  let uvLevel = null;
  let uvCategory = '';
  let uvText = '';

  if (uvResp && uvResp.data && uvResp.data.code === '200' && uvResp.data.daily && uvResp.data.daily.length > 0) {
    const uv = uvResp.data.daily[0];
    uvLevel = parseInt(uv.level, 10) || null;
    uvCategory = uv.category || '';
    uvText = uv.text || '';
  }

  if (!uvCategory) {
    const desc = now.text || '';
    if (desc.includes('晴')) uvCategory = '较强';
    else if (desc.includes('多云')) uvCategory = '中等';
    else uvCategory = '较弱';
  }

  const beijingNow = new Date(Date.now() + 8 * 60 * 60 * 1000);
  const updateTime =
    String(beijingNow.getUTCHours()).padStart(2, '0') +
    ':' +
    String(beijingNow.getUTCMinutes()).padStart(2, '0');

  const windScaleNum = parseInt(String(now.windScale || '1').split('-').pop(), 10) || 1;
  const windSpeedNum = parseFloat(now.windSpeed) || 0;
  const tempNum = parseInt(now.temp, 10);
  const feelsLikeNum = parseInt(now.feelsLike, 10);
  const precipNum = parseFloat(now.precip) || 0;

  return {
    success: true,
    data: {
      locationId,
      locationName,
      temp: isNaN(tempNum) ? 18 : tempNum,
      feelsLike: isNaN(feelsLikeNum) ? (isNaN(tempNum) ? 18 : tempNum) : feelsLikeNum,
      desc: now.text || '多云',
      iconCode: now.icon || '101',
      windDir: now.windDir || '微风',
      windScale: now.windScale || '1',
      windScaleNum,
      windSpeed: windSpeedNum,
      humidity: parseInt(now.humidity, 10) || 50,
      precip: precipNum,
      uvLevel,
      uvCategory,
      uvDisplay: uvCategory,
      uvText,
      updateTime
    }
  };
}
