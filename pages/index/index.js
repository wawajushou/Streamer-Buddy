const { resolveWeatherScene } = require('../../utils/chibiAssets');

const STORAGE_CITY_KEY = 'sb_selected_city_v2';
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

Page({
  data: {
    navMetrics: {
      statusBarHeight: 20,
      navContentHeight: 44,
      navTotalHeight: 64,
      menuRightGap: 100
    },
    greeting: '你好呀',
    dateLabel: '',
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
    scene: resolveWeatherScene({ temp: 18, desc: '晴', windScaleNum: 2, precip: 0 }),

    // 动漫小人吐槽气泡状态
    showBubble: false,
    bubbleText: '',
    bubbleIndex: 0,
    chibiBounce: false,

    // 城市切换弹窗
    showCitySheet: false,
    cityKeyword: '',
    citySearching: false,
    cityResults: [],
    locating: false,
    presetCities: PRESET_CITIES
  },

  bubbleTimer: null,
  searchTimer: null,

  onLoad: function () {
    const app = getApp();
    if (app && app.globalData && app.globalData.navMetrics) {
      this.setData({ navMetrics: app.globalData.navMetrics });
    }
    this.updateGreeting();
    const savedCity = this.getSavedCity();
    this.setData({
      'weather.locationId': savedCity.id,
      'weather.locationName': savedCity.displayName
    });
    this.fetchWeather(savedCity.id, savedCity.displayName);
  },

  onShow: function () {
    this.updateGreeting();
    // 每次回到首页根据当前时间重新评估白天/晚8点夜间小人状态
    const scene = resolveWeatherScene(this.data.weather);
    this.setData({ scene });
  },

  onUnload: function () {
    if (this.bubbleTimer) clearTimeout(this.bubbleTimer);
    if (this.searchTimer) clearTimeout(this.searchTimer);
  },

  onPullDownRefresh: function () {
    this.updateGreeting();
    this.fetchWeather(this.data.weather.locationId, this.data.weather.locationName, () => {
      wx.stopPullDownRefresh();
    });
  },

  getSavedCity: function () {
    try {
      const saved = wx.getStorageSync(STORAGE_CITY_KEY);
      if (saved && saved.id && saved.displayName) {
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
    const month = now.getMonth() + 1;
    const day = now.getDate();

    this.setData({
      greeting,
      dateLabel: `${month}月${day}日`,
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
          this.setData({
            weather: data,
            scene,
            weatherLoading: false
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

  // 点击动漫小人：弹出天气吐槽/暖心气泡 + 轻弹跳动效
  onTapChibi: function () {
    const bubbles = (this.data.scene && this.data.scene.bubbles) || ['今天也要开心呀～'];
    const nextIdx = this.data.bubbleIndex % bubbles.length;
    const text = bubbles[nextIdx];

    if (this.bubbleTimer) clearTimeout(this.bubbleTimer);

    this.setData({
      bubbleText: text,
      showBubble: true,
      bubbleIndex: nextIdx + 1,
      chibiBounce: true
    });

    setTimeout(() => {
      this.setData({ chibiBounce: false });
    }, 360);

    this.bubbleTimer = setTimeout(() => {
      this.setData({ showBubble: false });
    }, 4500);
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

  // ===== 跳转四大核心页面 =====
  goTechSupport: function () {
    wx.navigateTo({ url: '/pages/techSupport/techSupport' });
  },

  goCopywriter: function () {
    wx.navigateTo({ url: '/pages/copywriter/copywriter' });
  },

  goTreehole: function () {
    wx.navigateTo({ url: '/pages/treehole/treehole' });
  },

  goJourney: function () {
    wx.navigateTo({ url: '/pages/journey/journey' });
  },

  noop: function () {}
});
