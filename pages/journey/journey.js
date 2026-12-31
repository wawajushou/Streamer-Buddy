// 起点：2022年8月22日 00:00:00（北京时间 UTC+8）
const START_TIMESTAMP = Date.UTC(2022, 7, 22, -8, 0, 0);

// 云端 milestones 尚未录入照片时的示例预览（演示：高光漫画显影 + 日常胶片显影 + 同日多图连拍）
const DEMO_MILESTONES = [
  {
    id: 'demo_2022_1',
    date: '2022.08.22',
    year: '2022',
    isHighlight: true,
    activeIndex: 0,
    photos: [
      {
        caption: '一切开始的地方，故事从这一天悄悄拉开帷幕。',
        comicUrl: '/assets/cover_mic.jpg',
        originUrl: '/assets/chibi/weather_mild_walk.png',
        revealed: false
      }
    ]
  },
  {
    id: 'demo_2024_1',
    date: '2024.03.11',
    year: '2024',
    isHighlight: true,
    activeIndex: 0,
    photos: [
      {
        caption: '海埂大坝这时还没有意识到，它们的王来了。',
        comicUrl: '/assets/chibi/weather_cold_walk.png',
        originUrl: '/assets/cover_mic.jpg',
        revealed: false
      }
    ]
  },
  {
    id: 'demo_2024_2',
    date: '2024.07.13',
    year: '2024',
    isHighlight: true,
    activeIndex: 0,
    photos: [
      {
        caption: '万人直播间！（左滑看看同日连拍下一张 →）',
        comicUrl: '/assets/chibi/weather_hot_walk.png',
        originUrl: '/assets/cover_mic.jpg',
        revealed: false
      },
      {
        caption: '湿透了都（无漫画日常照，轻点体验复古胶片柔雾显影）',
        comicUrl: '',
        originUrl: '/assets/chibi/weather_light_rain_cool.png',
        revealed: false
      }
    ]
  },
  {
    id: 'demo_2026_1',
    date: '2026.01.01',
    year: '2026',
    isHighlight: false,
    activeIndex: 0,
    photos: [
      {
        caption: '2026 开工红！新的一年继续把日子唱得热气腾腾。',
        comicUrl: '',
        originUrl: '/assets/cover_mic.jpg',
        revealed: false
      }
    ]
  }
];

Page({
  data: {
    navMetrics: {
      statusBarHeight: 20,
      navContentHeight: 44,
      navTotalHeight: 64,
      menuRightGap: 100
    },
    elapsed: {
      totalDays: '0',
      years: 0,
      months: 0,
      days: 0,
      clock: '00:00:00'
    },
    loading: true,
    isDemoMode: false,

    // 按年份分册存储
    years: [], // [{ year: '2022', photoCount: 8 }]
    activeYear: '',
    nextYear: '',
    currentCards: [],
    currentYearPhotoCount: 0,
    scrollTop: 0
  },

  yearMap: {},
  timerHandle: null,

  onLoad: function () {
    const app = getApp();
    if (app && app.globalData && app.globalData.navMetrics) {
      this.setData({ navMetrics: app.globalData.navMetrics });
    }
    this.tickTimer();
    this.timerHandle = setInterval(() => this.tickTimer(), 1000);
    this.loadMilestones();
  },

  onUnload: function () {
    if (this.timerHandle) {
      clearInterval(this.timerHandle);
      this.timerHandle = null;
    }
  },

  goBack: function () {
    wx.navigateBack({ delta: 1 });
  },

  // 实时计算自 2022-08-22 至今的精准陪伴时长
  tickTimer: function () {
    const nowMs = Date.now();
    const diffMs = Math.max(0, nowMs - START_TIMESTAMP);
    const totalDaysNum = Math.floor(diffMs / 86400000) + 1;

    const bjNow = new Date(nowMs + 8 * 3600000);
    let y = bjNow.getUTCFullYear() - 2022;
    let m = bjNow.getUTCMonth() - 7;
    let d = bjNow.getUTCDate() - 22;

    if (d < 0) {
      m -= 1;
      const prevMonthLastDay = new Date(Date.UTC(bjNow.getUTCFullYear(), bjNow.getUTCMonth(), 0)).getUTCDate();
      d += prevMonthLastDay;
    }
    if (m < 0) {
      y -= 1;
      m += 12;
    }

    const hh = String(bjNow.getUTCHours()).padStart(2, '0');
    const mm = String(bjNow.getUTCMinutes()).padStart(2, '0');
    const ss = String(bjNow.getUTCSeconds()).padStart(2, '0');

    this.setData({
      elapsed: {
        totalDays: totalDaysNum.toLocaleString('en-US'),
        years: Math.max(0, y),
        months: Math.max(0, m),
        days: Math.max(0, d),
        clock: `${hh}:${mm}:${ss}`
      }
    });
  },

  // 分批加载云数据库 milestones（支持 100+ 节点无压力）
  loadMilestones: function () {
    this.setData({ loading: true });
    const db = wx.cloud.database();
    const allDocs = [];
    const batchSize = 20;

    const fetchBatch = (skip) => {
      db.collection('milestones')
        .orderBy('order', 'asc')
        .skip(skip)
        .limit(batchSize)
        .get({
          success: (res) => {
            const batch = res.data || [];
            allDocs.push(...batch);
            if (batch.length === batchSize && allDocs.length < 300) {
              fetchBatch(skip + batchSize);
            } else {
              this.applyMilestones(allDocs);
            }
          },
          fail: () => {
            this.applyMilestones([]);
          }
        });
    };

    fetchBatch(0);
  },

  normalizeDoc: function (doc, idx) {
    const dateStr = String(doc.date || '').replace(/-/g, '.');
    const yearStr = String(doc.year || (dateStr ? dateStr.slice(0, 4) : '2022'));

    let photos = [];
    if (Array.isArray(doc.photos) && doc.photos.length > 0) {
      photos = doc.photos.map((p) => ({
        caption: p.caption || '',
        comicUrl: p.comicFileId || p.comicUrl || '',
        originUrl: p.originFileId || p.originUrl || p.comicFileId || '',
        revealed: false
      }));
    } else {
      photos = [
        {
          caption: doc.caption || '',
          comicUrl: doc.comicFileId || doc.comicUrl || '',
          originUrl: doc.originFileId || doc.originUrl || doc.comicFileId || '',
          revealed: false
        }
      ];
    }

    const hasAnyComic = photos.some((p) => !!p.comicUrl);

    return {
      id: doc._id || `m_${idx}`,
      date: dateStr,
      year: yearStr,
      isHighlight: typeof doc.isHighlight === 'boolean' ? doc.isHighlight : hasAnyComic,
      isLandscape: !!doc.isLandscape,
      activeIndex: 0,
      photos
    };
  },

  applyMilestones: function (rawDocs) {
    let cards = [];
    let isDemoMode = false;

    if (!rawDocs || rawDocs.length === 0) {
      cards = DEMO_MILESTONES;
      isDemoMode = true;
    } else {
      cards = rawDocs.map((doc, idx) => this.normalizeDoc(doc, idx));
    }

    const map = {};
    const yearKeys = [];
    cards.forEach((card) => {
      if (!map[card.year]) {
        map[card.year] = [];
        yearKeys.push(card.year);
      }
      map[card.year].push(card);
    });

    yearKeys.sort();
    this.yearMap = map;

    const years = yearKeys.map((y) => ({
      year: y,
      photoCount: map[y].reduce((sum, c) => sum + c.photos.length, 0)
    }));

    const firstYear = yearKeys[0] || '';
    this.setData({
      loading: false,
      isDemoMode,
      years
    });
    if (firstYear) {
      this.activateYear(firstYear, false);
    }
  },

  activateYear: function (year, resetScroll) {
    // 切换前先把当前年份的显影进度存回内存缓存
    if (this.data.activeYear && this.data.currentCards.length > 0) {
      this.yearMap[this.data.activeYear] = this.data.currentCards;
    }

    const cards = this.yearMap[year] || [];
    const photoCount = cards.reduce((sum, c) => sum + c.photos.length, 0);
    const yearList = this.data.years.map((y) => y.year);
    const idx = yearList.indexOf(year);
    const nextYear = idx >= 0 && idx < yearList.length - 1 ? yearList[idx + 1] : '';

    const update = {
      activeYear: year,
      nextYear,
      currentCards: cards,
      currentYearPhotoCount: photoCount
    };

    if (resetScroll) {
      // 触发 scroll-top 回到顶部
      update.scrollTop = this.data.scrollTop === 0 ? 0.1 : 0;
    }

    this.setData(update);
  },

  switchYear: function (e) {
    const year = e.currentTarget.dataset.year;
    if (!year || year === this.data.activeYear) return;
    this.activateYear(year, true);
  },

  // 同日连拍滑动：同步切换当前下标，下方备注随之切换
  onSwiperChange: function (e) {
    const cardIdx = e.currentTarget.dataset.cardIdx;
    const current = e.detail.current;
    this.setData({
      [`currentCards[${cardIdx}].activeIndex`]: current
    });
  },

  // 柔光显影切换（高光漫画 <-> 原照 或 复古柔雾 <-> 原照）
  toggleReveal: function (e) {
    const cardIdx = e.currentTarget.dataset.cardIdx;
    const photoIdx = e.currentTarget.dataset.photoIdx;
    const card = this.data.currentCards[cardIdx];
    if (!card || !card.photos || !card.photos[photoIdx]) return;

    const nextRevealed = !card.photos[photoIdx].revealed;
    this.setData({
      [`currentCards[${cardIdx}].photos[${photoIdx}].revealed`]: nextRevealed
    });
  },

  // 全屏高清预览（自动将 cloud:// 转为临时 HTTPS 链接，确保真机预览不黑屏）
  previewPhoto: function (e) {
    const cardIdx = e.currentTarget.dataset.cardIdx;
    const photoIdx = e.currentTarget.dataset.photoIdx;
    const card = this.data.currentCards[cardIdx];
    if (!card || !card.photos || !card.photos[photoIdx]) return;

    const rawUrls = card.photos.map((p) => p.originUrl).filter(Boolean);
    const rawCurrent = card.photos[photoIdx].originUrl;
    if (!rawCurrent) return;

    const cloudIds = rawUrls.filter((u) => u.startsWith('cloud://'));
    if (cloudIds.length === 0) {
      wx.previewImage({
        current: rawCurrent,
        urls: rawUrls.length > 0 ? rawUrls : [rawCurrent]
      });
      return;
    }

    wx.showLoading({ title: '加载高清原照...', mask: true });
    wx.cloud.getTempFileURL({
      fileList: cloudIds,
      success: (res) => {
        wx.hideLoading();
        const urlMap = {};
        (res.fileList || []).forEach((item) => {
          if (item.fileID && item.tempFileURL) {
            urlMap[item.fileID] = item.tempFileURL;
          }
        });
        const resolvedUrls = rawUrls.map((u) => urlMap[u] || u);
        const resolvedCurrent = urlMap[rawCurrent] || rawCurrent;
        wx.previewImage({
          current: resolvedCurrent,
          urls: resolvedUrls.length > 0 ? resolvedUrls : [resolvedCurrent]
        });
      },
      fail: () => {
        wx.hideLoading();
        wx.previewImage({
          current: rawCurrent,
          urls: rawUrls.length > 0 ? rawUrls : [rawCurrent]
        });
      }
    });
  }
});
