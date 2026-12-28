const { TREEHOLE_PERSONAS } = require('../../utils/chibiAssets');

const PERSONA_STORAGE_KEY = 'sb_treehole_persona_v2';

Page({
  data: {
    navMetrics: {
      statusBarHeight: 20,
      navContentHeight: 44,
      navTotalHeight: 64,
      menuRightGap: 100
    },
    personas: TREEHOLE_PERSONAS,
    personaKey: 'gentle',
    currentPersona: TREEHOLE_PERSONAS[0],

    messages: [],
    memories: [],
    inputText: '',
    sending: false,
    scrollToId: '',
    showMemorySheet: false,

    roundsSinceExtract: 0
  },

  onLoad: function () {
    const app = getApp();
    if (app && app.globalData && app.globalData.navMetrics) {
      this.setData({ navMetrics: app.globalData.navMetrics });
    }
    this.restorePersona();
    this.loadActiveMessages();
    this.loadMemories();
  },

  goBack: function () {
    wx.navigateBack({ delta: 1 });
  },

  restorePersona: function () {
    try {
      const saved = wx.getStorageSync(PERSONA_STORAGE_KEY);
      if (saved) {
        const found = TREEHOLE_PERSONAS.find((p) => p.key === saved);
        if (found) {
          this.setData({ personaKey: found.key, currentPersona: found });
        }
      }
    } catch (e) {}
  },

  switchPersona: function (e) {
    const key = e.currentTarget.dataset.key;
    const found = TREEHOLE_PERSONAS.find((p) => p.key === key);
    if (!found || key === this.data.personaKey) return;
    this.setData({ personaKey: found.key, currentPersona: found });
    try {
      wx.setStorageSync(PERSONA_STORAGE_KEY, found.key);
    } catch (e) {}
  },

  // 读取当前未归档的树洞对话上下文
  loadActiveMessages: function () {
    const db = wx.cloud.database();
    db.collection('treeholeMessages')
      .where({ archived: false })
      .orderBy('createdAt', 'asc')
      .limit(40)
      .get({
        success: (res) => {
          const list = (res.data || []).map((m) => ({
            id: m._id,
            role: m.role,
            content: m.content
          }));
          this.setData({ messages: list });
          if (list.length > 0) this.scrollToBottom();
        },
        fail: () => {}
      });
  },

  // 读取长期树洞记忆
  loadMemories: function () {
    const db = wx.cloud.database();
    db.collection('treeholeMemories')
      .where({ active: true })
      .orderBy('createdAt', 'desc')
      .limit(20)
      .get({
        success: (res) => {
          this.setData({ memories: res.data || [] });
        },
        fail: () => {}
      });
  },

  onInputChange: function (e) {
    this.setData({ inputText: e.detail.value });
  },

  sendMessage: function () {
    if (this.data.sending) return;
    const text = (this.data.inputText || '').trim();
    if (!text) return;

    const userMsg = {
      id: Date.now() + '_u',
      role: 'user',
      content: text
    };
    const historyForApi = this.data.messages.map((m) => ({
      role: m.role,
      content: m.content
    }));
    const memoryTexts = this.data.memories.map((m) => m.summary);

    this.setData({
      messages: [...this.data.messages, userMsg],
      inputText: '',
      sending: true
    });
    this.scrollToBottom();
    this.persistMessage('user', text);

    wx.cloud.callFunction({
      name: 'aiAssistant',
      data: {
        action: 'treehole_chat',
        persona: this.data.personaKey,
        memories: memoryTexts,
        messages: historyForApi,
        userText: text
      },
      success: (res) => {
        const reply = (res.result && res.result.success && res.result.reply)
          ? res.result.reply
          : ((res.result && res.result.error) || '我还在呢，刚才信号稍微晃了一下，你再说一遍给我听吧～');

        const aiMsg = {
          id: Date.now() + '_a',
          role: 'assistant',
          content: reply
        };
        const updatedMsgs = [...this.data.messages, aiMsg];
        const nextRounds = this.data.roundsSinceExtract + 1;

        this.setData({
          messages: updatedMsgs,
          sending: false,
          roundsSinceExtract: nextRounds
        });
        this.scrollToBottom();
        this.persistMessage('assistant', reply);

        // 每 2 轮对话后台静默提炼一次长期“树洞记忆”
        if (nextRounds >= 2) {
          this.setData({ roundsSinceExtract: 0 });
          this.extractMemoriesSilently(updatedMsgs);
        }
      },
      fail: () => {
        const aiMsg = {
          id: Date.now() + '_a',
          role: 'assistant',
          content: '网络飘了一下，请确认 aiAssistant 云函数已部署后再和我聊聊呀'
        };
        this.setData({
          messages: [...this.data.messages, aiMsg],
          sending: false
        });
        this.scrollToBottom();
      }
    });
  },

  persistMessage: function (role, content) {
    const db = wx.cloud.database();
    db.collection('treeholeMessages').add({
      data: {
        role,
        content,
        persona: this.data.personaKey,
        archived: false,
        createdAt: Date.now()
      },
      fail: () => {}
    });
  },

  extractMemoriesSilently: function (allMessages) {
    const recent = allMessages.slice(-8).map((m) => ({ role: m.role, content: m.content }));
    const existing = this.data.memories.map((m) => m.summary);
    wx.cloud.callFunction({
      name: 'aiAssistant',
      data: {
        action: 'treehole_extract_memory',
        messages: recent,
        existingMemories: existing
      },
      success: (res) => {
        const items = (res.result && res.result.success && res.result.newMemories) || [];
        if (items.length === 0) return;
        const db = wx.cloud.database();
        const promises = items.map((summary) =>
          db.collection('treeholeMemories').add({
            data: { summary, active: true, createdAt: Date.now() }
          })
        );
        Promise.all(promises).then(() => {
          this.loadMemories();
        }).catch(() => {});
      },
      fail: () => {}
    });
  },

  // 清空烦恼 / 开启新一页（带强制二次确认）
  confirmClearSession: function () {
    wx.showModal({
      title: '清空当前会话',
      content: '确认清空当前会话，让这些烦恼翻篇、开启新的一页吗？（已沉淀的树洞记忆仍会保留）',
      confirmText: '确认清空',
      confirmColor: '#D4858A',
      cancelText: '再留会儿',
      success: (res) => {
        if (!res.confirm) return;
        // 清空前如果还有未提炼的新消息，顺手静默提炼记忆
        if (this.data.messages.length >= 2) {
          this.extractMemoriesSilently(this.data.messages);
        }
        const db = wx.cloud.database();
        db.collection('treeholeMessages')
          .where({ archived: false })
          .update({
            data: { archived: true },
            complete: () => {
              this.setData({ messages: [], roundsSinceExtract: 0 });
              wx.showToast({ title: '已翻开新的一页', icon: 'none' });
            }
          });
      }
    });
  },

  openMemorySheet: function () {
    this.loadMemories();
    this.setData({ showMemorySheet: true });
  },

  closeMemorySheet: function () {
    this.setData({ showMemorySheet: false });
  },

  deleteMemory: function (e) {
    const id = e.currentTarget.dataset.id;
    if (!id) return;
    const db = wx.cloud.database();
    db.collection('treeholeMemories').doc(id).update({
      data: { active: false },
      success: () => {
        this.setData({
          memories: this.data.memories.filter((m) => m._id !== id)
        });
        wx.showToast({ title: '已经轻轻忘掉啦', icon: 'none' });
      }
    });
  },

  scrollToBottom: function () {
    setTimeout(() => {
      this.setData({ scrollToId: 'hole-bottom' });
    }, 80);
  },

  noop: function () {}
});
