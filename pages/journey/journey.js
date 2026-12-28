// 起点：2022年8月22日 00:00:00（北京时间 UTC+8）
const START_TIMESTAMP = Date.UTC(2022, 7, 22, -8, 0, 0);

// 当云端 milestones 尚未录入照片时的极简预览示例
const DEMO_MILESTONES = [
  {
    id: 'demo_1',
    date: '2022.08.22',
    year: '2022',
    title: '第一场直播',
    caption: '故事从这一天悄悄开始，第一次拿起话筒面对镜头，紧张又闪闪发光。',
    comicUrl: '/assets/chibi/weather_mild_walk.png',
    originUrl: '/assets/chibi/weather_hot_walk.png',
    revealed: false
  },
  {
    id: 'demo_2',
    date: '2024.01.15',
    year: '2024',
    title: '海埂大坝的冬天',
    caption: '裹上格子围巾在风里唱完一首又一首，连海鸥都记得你的歌声。',
    comicUrl: '/assets/chibi/weather_cold_walk.png',
    originUrl: '/assets/chibi/weather_cool_walk.png',
    revealed: false
  },
  {
    id: 'demo_3',
    date: '2026.08.22',
    year: '2026',
    title: '第四年的坚持',
    caption: '回头看走过的路，原来每一次认真唱歌，都在把日子照亮。',
    comicUrl: '/assets/chibi/treehole_gentle.png',
    originUrl: '/assets/chibi/treehole_calm.png',
    revealed: false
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
    years: [],
    activeYear: '',
    yearGroups: [],
    scrollToId: ''
  },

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

    // 换算至北京时间计算自然年/月/日
    const bjNow = new Date(nowMs + 8 * 3600000);
    let y = bjNow.getUTCFullYear() - 2022;
    let m = bjNow.getUTCMonth() - 7; // 8月为索引7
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

  // 分批加载云数据库 milestones（支持 20~100+ 张照片）
  loadMilestones: function () {
    this.setData({ loading: true });
    const db = wx.cloud.database();
    const allItems = [];
    const batchSize = 20;

    const fetchBatch = (skip) => {
      db.collection('milestones')
        .orderBy('order', 'asc')
        .orderBy('date', 'asc')
        .skip(skip)
        .limit(batchSize)
        .get({
          success: (res) => {
            const batch = res.data || [];
            allItems.push(...batch);
            if (batch.length === batchSize && allItems.length < 200) {
              fetchBatch(skip + batchSize);
            } else {
              this.applyMilestones(allItems);
            }
          },
          fail: () => {
            this.applyMilestones([]);
          }
        });
    };

    fetchBatch(0);
  },

  applyMilestones: function (rawList) {
    let items = [];
    let isDemoMode = false;

    if (!rawList || rawList.length === 0) {
      items = DEMO_MILESTONES;
      isDemoMode = true;
    } else {
      items = rawList.map((doc, idx) => {
        const dateStr = String(doc.date || '').replace(/-/g, '.');
        const yearStr = String(doc.year || (dateStr ? dateStr.slice(0, 4) : '2022'));
        return {
          id: doc._id || `m_${idx}`,
          date: dateStr,
          year: yearStr,
          title: doc.title || '',
          caption: doc.caption || '',
          comicUrl: doc.comicFileId || doc.comicUrl || '',
          originUrl: doc.originFileId || doc.originUrl || doc.comicFileId || '',
          revealed: false
        };
      });
    }

    const groupMap = {};
    const years = [];
    items.forEach((item) => {
      if (!groupMap[item.year]) {
        groupMap[item.year] = [];
        years.push(item.year);
      }
      groupMap[item.year].push(item);
    });

    const yearGroups = years.map((y) => ({
      year: y,
      items: groupMap[y]
    }));

    this.setData({
      loading: false,
      isDemoMode,
      years,
      activeYear: years[0] || '',
      yearGroups
    });
  },

  jumpToYear: function (e) {
    const year = e.currentTarget.dataset.year;
    if (!year) return;
    this.setData({
      activeYear: year,
      scrollToId: `year-${year}`
    });
  },

  // 柔光显影切换：漫画图 <-> 真实原照
  toggleReveal: function (e) {
    const targetId = e.currentTarget.dataset.id;
    if (!targetId) return;

    const yearGroups = this.data.yearGroups.map((g) => ({
      ...g,
      items: g.items.map((card) =>
        card.id === targetId ? { ...card, revealed: !card.revealed } : card
      )
    }));

    this.setData({ yearGroups });
  },

  previewOrigin: function (e) {
    const url = e.currentTarget.dataset.url;
    if (!url) return;
    wx.previewImage({
      current: url,
      urls: [url]
    });
  }
});
