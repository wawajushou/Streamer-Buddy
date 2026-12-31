const { resolveWeatherScene, TREEHOLE_PERSONAS } = require('../../utils/chibiAssets');

const STORAGE_CITY_KEY = 'sb_selected_city_v2';
const PERSONA_STORAGE_KEY = 'sb_treehole_persona_v2';

const DEFAULT_CITY = {
  id: '101290116',
  displayName: '昆明 · 西山区'
};

const PRESET_CITIES = [
  { id: '101290116', displayName: '昆明 · 西山区' },
  { id: '101290101', displayName: '昆明市' },
  { id: '101290201', displayName: '大理' },
  { id: '101291401', displayName: '丽江' },
  { id: '101270101', displayName: '成都' },
  { id: '101010100', displayName: '北京' },
  { id: '101020100', displayName: '上海' },
  { id: '101050101', displayName: '哈尔滨' }
];

function computeUvHint(uvText) {
  const s = String(uvText || '');
  if (s.includes('很强') || s.includes('极强') || s.includes('强')) return '记得防晒';
  if (s.includes('中等')) return '适度防护';
  return '安心出门';
}

function computeHumidityHint(h) {
  const num = parseInt(h, 10) || 50;
  if (num < 35) return '偏干多喝水';
  if (num <= 68) return '体感舒适';
  return '略微湿润';
}

const initScene = resolveWeatherScene({ temp: 18, desc: '晴', windScaleNum: 2, precip: 0 });

Page({
  data: {
    activeTab: 'weather', // weather | assistant | journey

    navMetrics: {
      statusBarHeight: 20,
      navContentHeight: 44,
      navTotalHeight: 64,
      menuRightGap: 100
    },
    greeting: '你好呀',
    dateLabel: '',
    enDateLabel: '',
    weekday: '',

    weatherLoading: true,
    weather: {
      locationId: DEFAULT_CITY.id,
      locationName: DEFAULT_CITY.displayName,
      temp: 18,
      feelsLike: 18,
      desc: '获取中',
      windDir: '微风',
      windScale: '2',
      windScaleNum: 2,
      windSpeed: 6,
      humidity: 52,
      precip: 0,
      uvDisplay: '中等',
      updateTime: ''
    },
    uvHint: '适度防护',
    humidityHint: '体感舒适',
    scene: initScene,

    // 吐槽气泡状态（4秒自动柔和隐藏，戳小人重新浮现）
    showBubble: false,
    bubbleText: '',
    bubbleIndex: 0,
    bubblePop: false,
    chibiBounce: false,

    // 助手页同步展示当前树洞人设小人
    treeholePersona: TREEHOLE_PERSONAS[0],

    // 城市切换弹窗
    showCitySheet: false,
    cityKeyword: '',
    citySearching: false,
    cityResults: [],
    locating: false,
    presetCities: PRESET_CITIES
  },

  searchTimer: null,
  bubbleTimer: null,

  onLoad: function () {
    const app = getApp();
    if (app && app.globalData && app.globalData.navMetrics) {
      this.setData({ navMetrics: app.globalData.navMetrics });
    }
    this.updateGreeting();
    this.syncTreeholePersona();
    const savedCity = this.getSavedCity();
    this.setData({
      'weather.locationId': savedCity.id,
      'weather.locationName': savedCity.displayName
    });
    this.fetchWeather(savedCity.id, savedCity.displayName);
  },

  onShow: function () {
    this.updateGreeting();
    this.syncTreeholePersona();
    // 仅在跨越白天/晚8点边界时重算天气场景，避免切回页面无意义覆盖当前小人状态
    const hour = new Date().getHours();
    const shouldBeNight = hour >= 20 || hour < 6;
    if (this.data.scene && this.data.scene.isNight !== shouldBeNight) {
      const scene = resolveWeatherScene(this.data.weather);
      this.setData({ scene });
    }
    this.syncStatusBarColor();
  },

  onUnload: function () {
    if (this.searchTimer) clearTimeout(this.searchTimer);
    if (this.bubbleTimer) clearTimeout(this.bubbleTimer);
  },

  onPullDownRefresh: function () {
    this.updateGreeting();
    if (this.data.activeTab === 'weather') {
      this.fetchWeather(this.data.weather.locationId, this.data.weather.locationName, () => {
        wx.stopPullDownRefresh();
      });
    } else {
      wx.stopPullDownRefresh();
    }
  },

  // 切换底部悬浮胶囊 Tab
  switchTab: function (e) {
    const tab = e.currentTarget.dataset.tab;
    if (!tab || tab === this.data.activeTab) return;
    this.setData({ activeTab: tab }, () => {
      this.syncStatusBarColor();
    });
  },

  // 夜间天气页自动切换白色状态栏字体，其余页面黑色状态栏字体
  syncStatusBarColor: function () {
    const isDarkScreen = this.data.activeTab === 'weather' && this.data.scene && this.data.scene.isNight;
    wx.setNavigationBarColor({
      frontColor: isDarkScreen ? '#ffffff' : '#000000',
      backgroundColor: isDarkScreen ? '#242234' : '#FAF7F2',
      animation: { duration: 220, timingFunc: 'easeIn' },
      fail: () => {}
    });
  },

  syncTreeholePersona: function () {
    try {
      const savedKey = wx.getStorageSync(PERSONA_STORAGE_KEY);
      if (savedKey) {
        const found = TREEHOLE_PERSONAS.find((p) => p.key === savedKey);
        if (found) {
          this.setData({ treeholePersona: found });
        }
      }
    } catch (e) {}
  },

  getSavedCity: function () {
    try {
      const saved = wx.getStorageSync(STORAGE_CITY_KEY);
      if (saved && saved.id && saved.displayName) {
        if (saved.id === DEFAULT_CITY.id && saved.displayName === '海埂大坝') {
          return DEFAULT_CITY;
        }
        return saved;
      }
    } catch (e) {}
    return DEFAULT_CITY;
  },

  saveCity: function (city) {
    try {
      wx.setStorageSync(STORAGE_CITY_KEY, city);
    } catch (e) {}
  },

  updateGreeting: function () {
    const now = new Date();
    const h = now.getHours();
    let greeting = '你好呀';
    if (h < 6) greeting = '夜深了，早点休息';
    else if (h < 9) greeting = '早安，开启元气一天';
    else if (h < 12) greeting = '上午好，嗓子状态在线';
    else if (h < 14) greeting = '午安，记得好好吃饭';
    else if (h < 18) greeting = '下午好，慢慢来不着急';
    else if (h < 20) greeting = '傍晚好，辛苦一整天啦';
    else greeting = '晚上好，放松一下吧';

    const weeks = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
    const enMonths = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
    const mIdx = now.getMonth();
    const dNum = String(now.getDate()).padStart(2, '0');
    this.setData({
      greeting,
      dateLabel: `${mIdx + 1}月${now.getDate()}日`,
      enDateLabel: `${enMonths[mIdx]} ${dNum}`,
      weekday: weeks[now.getDay()]
    });
  },

  fetchWeather: function (location, locationName, doneCb) {
    this.setData({ weatherLoading: true });
    wx.cloud.callFunction({
      name: 'getWeather',
      data: {
        action: 'now',
        location: location || DEFAULT_CITY.id,
        locationName: locationName || DEFAULT_CITY.displayName
      },
      success: (res) => {
        if (res.result && res.result.success && res.result.data) {
          const raw = res.result.data;
          const cleanUv = String(raw.uvDisplay || raw.uvCategory || '中等').replace(/^紫外线(指数)?\s*/, '');
          const data = {
            locationId: raw.locationId || location || DEFAULT_CITY.id,
            locationName: raw.locationName || raw.location || locationName || DEFAULT_CITY.displayName,
            temp: typeof raw.temp === 'number' ? raw.temp : 18,
            feelsLike: typeof raw.feelsLike === 'number' ? raw.feelsLike : (typeof raw.temp === 'number' ? raw.temp : 18),
            desc: raw.desc || '多云',
            windDir: raw.windDir || '微风',
            windScale: raw.windScale || '1',
            windScaleNum: raw.windScaleNum || 1,
            windSpeed: typeof raw.windSpeed === 'number' ? raw.windSpeed : 0,
            humidity: raw.humidity || 50,
            precip: raw.precip || 0,
            uvDisplay: cleanUv,
            updateTime: raw.updateTime || ''
          };
          const scene = resolveWeatherScene(data);
          console.log('[weather scene]', data.locationName, `${data.temp}°(体感${data.feelsLike}°)`, data.desc, `风${data.windScaleNum}级`, '->', scene.spriteKey);
          this.setData({
            weather: data,
            uvHint: computeUvHint(cleanUv),
            humidityHint: computeHumidityHint(data.humidity),
            scene,
            bubbleIndex: 0,
            weatherLoading: false
          }, () => {
            this.syncStatusBarColor();
            this.flashBubble((scene.bubbles && scene.bubbles[0]) || '', 4200);
          });
          this.saveCity({ id: data.locationId, displayName: data.locationName });
        } else {
          console.error('[index] getWeather result error:', res);
          this.setData({ weatherLoading: false });
          wx.showToast({ title: (res.result && res.result.error) || '天气刷新稍后再试', icon: 'none' });
        }
      },
      fail: (err) => {
        console.error('[index] getWeather callFunction fail:', err);
        this.setData({ weatherLoading: false });
        wx.showToast({ title: '天气请求失败，请检查云函数日志', icon: 'none' });
      },
      complete: () => {
        if (typeof doneCb === 'function') doneCb();
      }
    });
  },

  refreshWeather: function () {
    if (this.data.weatherLoading) return;
    this.fetchWeather(this.data.weather.locationId, this.data.weather.locationName);
  },

  // 弹出吐槽气泡并在指定毫秒后自动柔和淡出
  flashBubble: function (text, durationMs = 4200) {
    if (!text) return;
    if (this.bubbleTimer) clearTimeout(this.bubbleTimer);
    this.setData({
      bubbleText: text,
      showBubble: true,
      bubblePop: true
    });
    setTimeout(() => {
      this.setData({ bubblePop: false });
    }, 280);
    this.bubbleTimer = setTimeout(() => {
      this.setData({ showBubble: false });
    }, durationMs);
  },

  // 点击动漫小人：切换吐槽气泡（4秒自动消失）+ 轻弹跳
  onTapChibi: function () {
    const bubbles = (this.data.scene && this.data.scene.bubbles) || ['今天也要开心呀～'];
    const nextIdx = (this.data.bubbleIndex + 1) % bubbles.length;
    const text = bubbles[nextIdx];

    this.setData({
      bubbleIndex: nextIdx,
      chibiBounce: true
    });
    this.flashBubble(text, 4200);

    setTimeout(() => {
      this.setData({ chibiBounce: false });
    }, 360);
  },

  // ===== 城市切换弹窗 =====
  openCitySheet: function () {
    this.setData({ showCitySheet: true });
  },

  closeCitySheet: function () {
    this.setData({ showCitySheet: false });
  },

  onCityInput: function (e) {
    const val = e.detail.value;
    this.setData({ cityKeyword: val });
    if (this.searchTimer) clearTimeout(this.searchTimer);
    if (!val.trim()) {
      this.setData({ cityResults: [], citySearching: false });
      return;
    }
    this.searchTimer = setTimeout(() => {
      this.doSearchCity();
    }, 350);
  },

  clearCitySearch: function () {
    this.setData({ cityKeyword: '', cityResults: [], citySearching: false });
  },

  doSearchCity: function () {
    const kw = (this.data.cityKeyword || '').trim();
    if (!kw) return;
    this.setData({ citySearching: true });
    wx.cloud.callFunction({
      name: 'getWeather',
      data: { action: 'search', keyword: kw },
      success: (res) => {
        const list = (res.result && res.result.success && res.result.data) || [];
        this.setData({ cityResults: list, citySearching: false });
      },
      fail: () => {
        this.setData({ citySearching: false });
        wx.showToast({ title: '搜索城市失败', icon: 'none' });
      }
    });
  },

  pickCity: function (e) {
    const city = e.currentTarget.dataset.city;
    if (!city || !city.id) return;
    this.setData({ showCitySheet: false, cityKeyword: '', cityResults: [] });
    this.fetchWeather(city.id, city.displayName);
  },

  selectDefaultCity: function () {
    this.setData({ showCitySheet: false, cityKeyword: '', cityResults: [] });
    this.fetchWeather(DEFAULT_CITY.id, DEFAULT_CITY.displayName);
  },

  locateCurrentCity: function () {
    if (this.data.locating) return;
    this.setData({ locating: true });
    wx.getLocation({
      type: 'gcj02',
      success: (pos) => {
        const coord = `${pos.longitude.toFixed(4)},${pos.latitude.toFixed(4)}`;
        this.setData({ locating: false, showCitySheet: false });
        this.fetchWeather(coord, '当前位置');
      },
      fail: () => {
        this.setData({ locating: false });
        wx.showModal({
          title: '定位未开启',
          content: '请在小程序设置中允许获取位置信息，或直接搜索城市名称。',
          confirmText: '去设置',
          success: (res) => {
            if (res.confirm) wx.openSetting();
          }
        });
      }
    });
  },

  // ===== 跳转四大二级页 + 快捷直达 =====
  goTechSupport: function () {
    wx.navigateTo({ url: '/pages/techSupport/techSupport' });
  },

  goTechPhoto: function () {
    wx.navigateTo({ url: '/pages/techSupport/techSupport?action=photo' });
  },

  goTechFault: function (e) {
    const idx = e.currentTarget.dataset.fault;
    wx.navigateTo({ url: `/pages/techSupport/techSupport?fault=${idx}` });
  },

  goCopywriter: function () {
    wx.navigateTo({ url: '/pages/copywriter/copywriter' });
  },

  goCopyScene: function (e) {
    const scene = e.currentTarget.dataset.scene;
    wx.navigateTo({ url: `/pages/copywriter/copywriter?scene=${scene}` });
  },

  goTreehole: function () {
    wx.navigateTo({ url: '/pages/treehole/treehole' });
  },

  goJourney: function () {
    wx.navigateTo({ url: '/pages/journey/journey' });
  },

  noop: function () {}
});
