const DEVICE_CACHE_KEY = 'sb_device_profile_v2';

const QUICK_FAULTS = [
  { label: '突然没声音', prompt: '我这边突然没声音了，帮我从最简单最常见的地方开始一步步查一下。' },
  { label: '有电流 / 底噪', prompt: '麦里面听着有滋滋的电流声或底噪，帮我排查一下可能是什么原因。' },
  { label: '啸叫 / 回音', prompt: '直播间里出现尖锐啸叫或者重音回音了，先教我怎么快速关掉。' },
  { label: '声卡连不上', prompt: '电脑或手机识别不到我的声卡了，应该先看哪里？' },
  { label: '电源异常', prompt: '户外电源好像供电不稳或者报错了，帮我先安全排查一下。' },
  { label: '网络卡顿 / 掉帧', prompt: '户外直播移动网络突然很卡、一直在掉帧转圈，怎么快速稳住网络？' }
];

Page({
  data: {
    navMetrics: {
      statusBarHeight: 20,
      navContentHeight: 44,
      navTotalHeight: 64,
      menuRightGap: 100
    },
    quickFaults: QUICK_FAULTS,

    sessionId: '',
    messages: [],
    inputText: '',
    pendingImagePath: '',
    sending: false,
    uploadingPhoto: false,
    scrollToId: '',

    // 设备档案
    showDeviceSheet: false,
    hasDeviceProfile: false,
    savingDevice: false,
    deviceDocId: '',
    deviceForm: {
      computer: '',
      soundCard: '',
      microphone: '',
      software: '',
      powerStation: '',
      mobileNet: ''
    },

    // 历史排查记录
    showHistorySheet: false,
    sessions: []
  },

  onLoad: function (options) {
    const app = getApp();
    if (app && app.globalData && app.globalData.navMetrics) {
      this.setData({ navMetrics: app.globalData.navMetrics });
    }
    this.loadDeviceProfile();
    this.fetchSessions();

    if (options && options.action === 'photo') {
      setTimeout(() => this.choosePhoto(), 320);
    } else if (options && options.fault !== undefined) {
      const idx = parseInt(options.fault, 10);
      if (!isNaN(idx) && QUICK_FAULTS[idx]) {
        setTimeout(() => {
          this.setData({ inputText: QUICK_FAULTS[idx].prompt }, () => this.sendMessage());
        }, 280);
      }
    }
  },

  goBack: function () {
    wx.navigateBack({ delta: 1 });
  },

  // ===== 设备档案读写（本地缓存 + 云端 userProfile） =====
  loadDeviceProfile: function () {
    try {
      const cached = wx.getStorageSync(DEVICE_CACHE_KEY);
      if (cached) {
        this.applyDeviceForm(cached);
      }
    } catch (e) {}

    const db = wx.cloud.database();
    db.collection('userProfile').where({ type: 'devices' }).limit(1).get({
      success: (res) => {
        if (res.data && res.data.length > 0) {
          const doc = res.data[0];
          const form = doc.devices || {};
          this.setData({ deviceDocId: doc._id });
          this.applyDeviceForm(form);
          try {
            wx.setStorageSync(DEVICE_CACHE_KEY, form);
          } catch (e) {}
        }
      },
      fail: () => {}
    });
  },

  applyDeviceForm: function (form) {
    const merged = {
      computer: form.computer || '',
      soundCard: form.soundCard || '',
      microphone: form.microphone || '',
      software: form.software || '',
      powerStation: form.powerStation || '',
      mobileNet: form.mobileNet || ''
    };
    const hasAny = Object.values(merged).some((v) => v && v.trim());
    this.setData({ deviceForm: merged, hasDeviceProfile: hasAny });
  },

  openDeviceSheet: function () {
    this.setData({ showDeviceSheet: true });
  },

  closeDeviceSheet: function () {
    this.setData({ showDeviceSheet: false });
  },

  onDeviceFieldInput: function (e) {
    const field = e.currentTarget.dataset.field;
    this.setData({ [`deviceForm.${field}`]: e.detail.value });
  },

  saveDeviceProfile: function () {
    if (this.data.savingDevice) return;
    this.setData({ savingDevice: true });
    const form = this.data.deviceForm;
    const hasAny = Object.values(form).some((v) => v && v.trim());

    try {
      wx.setStorageSync(DEVICE_CACHE_KEY, form);
    } catch (e) {}

    const db = wx.cloud.database();
    const onDone = () => {
      this.setData({
        savingDevice: false,
        hasDeviceProfile: hasAny,
        showDeviceSheet: false
      });
      wx.showToast({ title: '设备档案已保存', icon: 'success' });
    };

    if (this.data.deviceDocId) {
      db.collection('userProfile').doc(this.data.deviceDocId).update({
        data: { devices: form, updatedAt: Date.now() },
        success: onDone,
        fail: onDone
      });
    } else {
      db.collection('userProfile').add({
        data: { type: 'devices', devices: form, updatedAt: Date.now() },
        success: (res) => {
          this.setData({ deviceDocId: res._id });
          onDone();
        },
        fail: onDone
      });
    }
  },

  // ===== 历史记录 =====
  fetchSessions: function () {
    const db = wx.cloud.database();
    db.collection('techSessions').orderBy('updatedAt', 'desc').limit(20).get({
      success: (res) => {
        const list = (res.data || []).map((item) => ({
          ...item,
          timeText: this.formatTime(item.updatedAt)
        }));
        this.setData({ sessions: list });
      },
      fail: () => {}
    });
  },

  openHistorySheet: function () {
    this.fetchSessions();
    this.setData({ showHistorySheet: true });
  },

  closeHistorySheet: function () {
    this.setData({ showHistorySheet: false });
  },

  loadSession: function (e) {
    const session = e.currentTarget.dataset.session;
    if (!session) return;
    this.setData({
      sessionId: session._id,
      messages: session.messages || [],
      showHistorySheet: false
    });
    this.scrollToBottom();
  },

  startNewSession: function () {
    this.setData({
      sessionId: '',
      messages: [],
      inputText: '',
      pendingImagePath: ''
    });
  },

  // ===== 拍照 / 选图 & 发消息 =====
  choosePhoto: function () {
    if (this.data.sending) return;
    wx.chooseMedia({
      count: 1,
      mediaType: ['image'],
      sourceType: ['camera', 'album'],
      sizeType: ['compressed'],
      success: (res) => {
        const file = res.tempFiles && res.tempFiles[0];
        if (file && file.tempFilePath) {
          this.setData({ pendingImagePath: file.tempFilePath });
        }
      }
    });
  },

  clearPendingImage: function () {
    this.setData({ pendingImagePath: '' });
  },

  previewPhoto: function (e) {
    const url = e.currentTarget.dataset.url;
    if (!url) return;
    wx.previewImage({ current: url, urls: [url] });
  },

  onInputChange: function (e) {
    this.setData({ inputText: e.detail.value });
  },

  tapQuickFault: function (e) {
    const prompt = e.currentTarget.dataset.prompt;
    if (!prompt || this.data.sending) return;
    this.setData({ inputText: prompt }, () => {
      this.sendMessage();
    });
  },

  sendMessage: function () {
    if (this.data.sending) return;
    const text = (this.data.inputText || '').trim();
    const imgPath = this.data.pendingImagePath;
    if (!text && !imgPath) return;

    const userMsg = {
      id: Date.now() + '_u',
      role: 'user',
      content: text || '帮我看看这张图里哪里出问题啦',
      imageUrl: imgPath || ''
    };

    const historyForApi = this.data.messages.map((m) => ({
      role: m.role,
      content: m.content
    }));

    const nextMessages = [...this.data.messages, userMsg];
    this.setData({
      messages: nextMessages,
      inputText: '',
      pendingImagePath: '',
      sending: true,
      uploadingPhoto: !!imgPath
    });
    this.scrollToBottom();

    const invokeAi = (fileID) => {
      this.setData({ uploadingPhoto: false });
      wx.cloud.callFunction({
        name: 'aiAssistant',
        data: {
          action: 'tech_chat',
          devices: this.data.deviceForm,
          messages: historyForApi,
          userText: userMsg.content,
          imageFileId: fileID || ''
        },
        success: (res) => {
          const replyText = (res.result && res.result.success && res.result.reply)
            ? res.result.reply
            : ((res.result && res.result.error) || '刚才信号有点弱，再发一次试试吧～');

          const aiMsg = {
            id: Date.now() + '_a',
            role: 'assistant',
            content: replyText
          };

          const updatedMsgs = this.data.messages.map((m) =>
            m.id === userMsg.id && fileID ? { ...m, imageUrl: fileID } : m
          );
          const finalMsgs = [...updatedMsgs, aiMsg];
          this.setData({ messages: finalMsgs, sending: false });
          this.scrollToBottom();
          this.persistSession(finalMsgs);
        },
        fail: () => {
          const aiMsg = {
            id: Date.now() + '_a',
            role: 'assistant',
            content: '网络开小差啦，请确认已部署 aiAssistant 云函数后再试试哦～'
          };
          this.setData({ messages: [...this.data.messages, aiMsg], sending: false });
          this.scrollToBottom();
        }
      });
    };

    if (imgPath) {
      const cloudPath = `tech_uploads/${Date.now()}_${Math.floor(Math.random() * 1000)}.jpg`;
      wx.cloud.uploadFile({
        cloudPath,
        filePath: imgPath,
        success: (upRes) => invokeAi(upRes.fileID),
        fail: () => {
          this.setData({ sending: false, uploadingPhoto: false });
          wx.showToast({ title: '图片上传失败，请重试', icon: 'none' });
        }
      });
    } else {
      invokeAi('');
    }
  },

  persistSession: function (messages) {
    const db = wx.cloud.database();
    const firstUser = messages.find((m) => m.role === 'user');
    const title = firstUser ? firstUser.content.slice(0, 22) : '设备排查';
    const now = Date.now();

    if (this.data.sessionId) {
      db.collection('techSessions').doc(this.data.sessionId).update({
        data: { messages, updatedAt: now },
        fail: () => {}
      });
    } else {
      db.collection('techSessions').add({
        data: { title, messages, createdAt: now, updatedAt: now },
        success: (res) => {
          this.setData({ sessionId: res._id });
        },
        fail: () => {}
      });
    }
  },

  scrollToBottom: function () {
    setTimeout(() => {
      this.setData({ scrollToId: 'msg-bottom' });
    }, 80);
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
