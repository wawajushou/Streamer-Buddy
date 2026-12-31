const SAMPLE_CACHE_KEY = 'sb_writing_samples_v2';

const GRID_SCENES = [
  {
    key: 'badge_upgrade',
    name: '灯牌升级致谢',
    sub: '16 / 18 / 20 级信件',
    defaultLength: 'long',
    detailPlaceholder: '如：每天早上都准时来听我唱歌…'
  },
  {
    key: 'after_live',
    name: '下播谢榜',
    sub: '直播结束暖心致谢',
    defaultLength: 'medium',
    detailPlaceholder: '如：今天降温嗓子累，多亏大家陪着…'
  },
  {
    key: 'anniversary',
    name: '直播周年纪念',
    sub: '一路坚持的心路长文',
    defaultLength: 'long',
    detailPlaceholder: '如：不知不觉已经播了第四年…'
  },
  {
    key: 'host_birthday',
    name: '直播间过生日',
    sub: '写给陪我庆生的大家',
    defaultLength: 'long',
    detailPlaceholder: '如：谢谢大家今天陪我吹蜡烛…'
  }
];

const POLISH_SCENE = {
  key: 'polish',
  name: '自由润色扩写',
  sub: '把零散想法顺成真诚好文',
  defaultLength: 'medium',
  detailPlaceholder: '直接把你想说的几句大白话打在这里…'
};

const ALL_SCENES = [...GRID_SCENES, POLISH_SCENE];

const LENGTH_OPTIONS = [
  { key: 'short', short: '短句暖心', range: '约100字', label: '短句暖心（约80-130字）' },
  { key: 'medium', short: '适中走心', range: '200-300字', label: '适中走心（约200-300字）' },
  { key: 'long', short: '长篇书信', range: '400-500字', label: '长篇书信（约400-500字）' }
];

const TONE_OPTIONS = ['真诚大白话', '温柔细腻', '俏皮亲切', '微文艺'];

Page({
  data: {
    navMetrics: {
      statusBarHeight: 20,
      navContentHeight: 44,
      navTotalHeight: 64,
      menuRightGap: 100
    },
    gridScenes: GRID_SCENES,
    badgeLevels: ['16级', '18级', '20级'],
    lengthOptions: LENGTH_OPTIONS,
    toneOptions: TONE_OPTIONS,

    selectedScene: 'badge_upgrade',
    badgeLevel: '16级',
    targetName: '',
    topic: '',
    detailPoints: [''],
    polishText: '',
    lengthKey: 'long',
    toneLabel: '真诚大白话',
    detailPlaceholder: GRID_SCENES[0].detailPlaceholder,

    generating: false,
    resultText: '',
    resultSceneName: '',
    revisionInput: '',
    scrollToId: '',

    // 个人写作样本
    showSampleSheet: false,
    writingSamples: '',
    sampleDraft: '',
    sampleDocId: '',
    savingSample: false,

    // 历史文案
    showHistorySheet: false,
    historyList: []
  },

  onLoad: function (options) {
    const app = getApp();
    if (app && app.globalData && app.globalData.navMetrics) {
      this.setData({ navMetrics: app.globalData.navMetrics });
    }
    if (options && options.scene) {
      const found = ALL_SCENES.find((s) => s.key === options.scene);
      if (found) {
        this.setData({
          selectedScene: found.key,
          lengthKey: found.defaultLength,
          detailPlaceholder: found.detailPlaceholder
        });
      }
    }
    this.loadWritingSamples();
    this.fetchHistory();
  },

  goBack: function () {
    wx.navigateBack({ delta: 1 });
  },

  selectScene: function (e) {
    const key = e.currentTarget.dataset.key;
    const found = ALL_SCENES.find((s) => s.key === key) || GRID_SCENES[0];
    this.setData({
      selectedScene: key,
      lengthKey: found.defaultLength,
      detailPlaceholder: found.detailPlaceholder
    });
  },

  selectBadgeLevel: function (e) {
    this.setData({ badgeLevel: e.currentTarget.dataset.level });
  },

  onTargetInput: function (e) {
    this.setData({ targetName: e.detail.value });
  },

  onTopicInput: function (e) {
    this.setData({ topic: e.detail.value });
  },

  // 分点式细节回忆输入
  onPointInput: function (e) {
    const idx = e.currentTarget.dataset.index;
    const val = e.detail.value;
    this.setData({ [`detailPoints[${idx}]`]: val });
  },

  addDetailPoint: function () {
    if (this.data.detailPoints.length >= 6) return;
    this.setData({
      detailPoints: [...this.data.detailPoints, '']
    });
  },

  removeDetailPoint: function (e) {
    const idx = e.currentTarget.dataset.index;
    if (this.data.detailPoints.length <= 1) return;
    const next = this.data.detailPoints.filter((_, i) => i !== idx);
    this.setData({ detailPoints: next });
  },

  onPolishTextInput: function (e) {
    this.setData({ polishText: e.detail.value });
  },

  selectLength: function (e) {
    this.setData({ lengthKey: e.currentTarget.dataset.key });
  },

  selectTone: function (e) {
    this.setData({ toneLabel: e.currentTarget.dataset.tone });
  },

  onRevisionInput: function (e) {
    this.setData({ revisionInput: e.detail.value });
  },

  composeDetailText: function () {
    if (this.data.selectedScene === 'polish') {
      return (this.data.polishText || '').trim();
    }
    const valid = (this.data.detailPoints || [])
      .map((s) => String(s || '').trim())
      .filter(Boolean);
    if (valid.length === 0) return '';
    if (valid.length === 1) return valid[0];
    return valid.map((item, i) => `${i + 1}. ${item}`).join('\n');
  },

  // ===== 生成 / 修改文案 =====
  generateCopy: function () {
    if (this.data.generating) return;
    if (this.data.selectedScene === 'polish' && !this.data.polishText.trim() && !this.data.topic.trim()) {
      wx.showToast({ title: '先写下主题或几句想法吧', icon: 'none' });
      return;
    }
    this.callCopyApi('');
  },

  submitRevision: function () {
    if (this.data.generating) return;
    const note = (this.data.revisionInput || '').trim();
    if (!note || !this.data.resultText) return;
    this.callCopyApi(note);
  },

  callCopyApi: function (revisionNote) {
    const sceneObj = ALL_SCENES.find((s) => s.key === this.data.selectedScene) || GRID_SCENES[0];
    const lenObj = LENGTH_OPTIONS.find((l) => l.key === this.data.lengthKey) || LENGTH_OPTIONS[1];
    const sceneTitle = this.data.selectedScene === 'badge_upgrade'
      ? `${sceneObj.name} · ${this.data.badgeLevel}`
      : sceneObj.name;
    const composedDetail = this.composeDetailText();

    this.setData({ generating: true });

    wx.cloud.callFunction({
      name: 'aiAssistant',
      data: {
        action: 'copywriter_generate',
        scene: this.data.selectedScene,
        badgeLevel: this.data.selectedScene === 'badge_upgrade' ? this.data.badgeLevel : '',
        targetName: this.data.targetName,
        topic: this.data.selectedScene === 'polish' ? this.data.topic : '',
        detail: composedDetail,
        lengthLabel: lenObj.label,
        toneLabel: this.data.toneLabel,
        writingSamples: this.data.writingSamples,
        previousDraft: revisionNote ? this.data.resultText : '',
        revisionNote: revisionNote || ''
      },
      success: (res) => {
        if (res.result && res.result.success && res.result.content) {
          const content = res.result.content;
          this.setData({
            resultText: content,
            resultSceneName: sceneTitle,
            revisionInput: '',
            generating: false
          });
          setTimeout(() => {
            this.setData({ scrollToId: 'result-anchor' });
          }, 120);
          this.saveHistoryRecord(sceneTitle, content, composedDetail);
        } else {
          this.setData({ generating: false });
          wx.showToast({ title: (res.result && res.result.error) || '生成失败，请重试', icon: 'none' });
        }
      },
      fail: () => {
        this.setData({ generating: false });
        wx.showToast({ title: '请先部署 aiAssistant 云函数', icon: 'none' });
      }
    });
  },

  copyResult: function () {
    if (!this.data.resultText) return;
    wx.setClipboardData({
      data: this.data.resultText,
      success: () => {
        wx.showToast({ title: '已复制，去粘贴吧', icon: 'success' });
      }
    });
  },

  // ===== 我的写作样本 =====
  loadWritingSamples: function () {
    try {
      const cached = wx.getStorageSync(SAMPLE_CACHE_KEY);
      if (cached) {
        this.setData({ writingSamples: cached, sampleDraft: cached });
      }
    } catch (e) {}

    const db = wx.cloud.database();
    db.collection('userProfile').where({ type: 'writingSamples' }).limit(1).get({
      success: (res) => {
        if (res.data && res.data.length > 0) {
          const doc = res.data[0];
          const text = doc.content || '';
          this.setData({ sampleDocId: doc._id, writingSamples: text, sampleDraft: text });
          try {
            wx.setStorageSync(SAMPLE_CACHE_KEY, text);
          } catch (e) {}
        }
      },
      fail: () => {}
    });
  },

  openSampleSheet: function () {
    this.setData({ showSampleSheet: true, sampleDraft: this.data.writingSamples });
  },

  closeSampleSheet: function () {
    this.setData({ showSampleSheet: false });
  },

  onSampleInput: function (e) {
    this.setData({ sampleDraft: e.detail.value });
  },

  saveWritingSamples: function () {
    if (this.data.savingSample) return;
    this.setData({ savingSample: true });
    const text = (this.data.sampleDraft || '').trim();

    try {
      wx.setStorageSync(SAMPLE_CACHE_KEY, text);
    } catch (e) {}

    const db = wx.cloud.database();
    const finish = () => {
      this.setData({
        writingSamples: text,
        savingSample: false,
        showSampleSheet: false
      });
      wx.showToast({ title: '口吻样本已保存', icon: 'success' });
    };

    if (this.data.sampleDocId) {
      db.collection('userProfile').doc(this.data.sampleDocId).update({
        data: { content: text, updatedAt: Date.now() },
        success: finish,
        fail: finish
      });
    } else {
      db.collection('userProfile').add({
        data: { type: 'writingSamples', content: text, updatedAt: Date.now() },
        success: (res) => {
          this.setData({ sampleDocId: res._id });
          finish();
        },
        fail: finish
      });
    }
  },

  // ===== 历史文案 =====
  saveHistoryRecord: function (sceneName, content, detailText) {
    const db = wx.cloud.database();
    db.collection('copywriterHistory').add({
      data: {
        scene: this.data.selectedScene,
        sceneName,
        targetName: (this.data.targetName || '').trim(),
        topic: (this.data.topic || '').trim(),
        detail: detailText || '',
        content,
        createdAt: Date.now()
      },
      fail: () => {}
    });
  },

  fetchHistory: function () {
    const db = wx.cloud.database();
    db.collection('copywriterHistory').orderBy('createdAt', 'desc').limit(25).get({
      success: (res) => {
        const list = (res.data || []).map((item) => ({
          ...item,
          timeText: this.formatTime(item.createdAt)
        }));
        this.setData({ historyList: list });
      },
      fail: () => {}
    });
  },

  openHistorySheet: function () {
    this.fetchHistory();
    this.setData({ showHistorySheet: true });
  },

  closeHistorySheet: function () {
    this.setData({ showHistorySheet: false });
  },

  pickHistoryItem: function (e) {
    const item = e.currentTarget.dataset.item;
    if (!item) return;
    this.setData({
      resultText: item.content,
      resultSceneName: item.sceneName || '历史文案',
      showHistorySheet: false
    });
    setTimeout(() => {
      this.setData({ scrollToId: 'result-anchor' });
    }, 100);
  },

  formatTime: function (ts) {
    if (!ts) return '';
    const d = new Date(ts);
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    const h = String(d.getHours()).padStart(2, '0');
    const min = String(d.getMinutes()).padStart(2, '0');
    return `${m}-${day} ${h}:${min}`;
  },

  noop: function () {}
});
