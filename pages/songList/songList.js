// 曲库歌曲页面 - 左滑编辑 + 搜索 + 分类视图

Page({
  data: {
    allSongs: [],
    displaySongs: [],
    groupedSongs: [],
    loading: true,
    searchKeyword: '',

    // 视图模式：default / vibe / stage
    viewMode: 'default',

    // 编辑弹窗
    showEditModal: false,
    editSong: null,

    // 表单数据
    formName: '',
    formVibe: '',
    formStage: '',

    // 查重结果
    nameExists: false,

    // 选项
    vibeOptions: ['动感热场', '抒情走心', '经典回忆'],
    stageOptions: ['开播前期', '直播中场', '临近下播'],

    // Tab
    tabs: [
      { key: 'default', label: '默认' },
      { key: 'vibe', label: '风格' },
      { key: 'stage', label: '直播阶段' }
    ]
  },

  onLoad: function () {
    this.fetchSongs();
  },

  // ==================== 数据加载 ====================

  fetchSongs: function () {
    this.setData({ loading: true });
    
    wx.cloud.callFunction({
      name: 'getAllSongs',
      success: (res) => {
        if (res.result && res.result.success) {
          const songs = res.result.data.map(s => ({
            _id: s._id,
            song_name: s.song_name,
            vibe: this.extractKeyword(s.vibe || ''),
            broadcast_stage: this.extractKeyword(s.broadcast_stage || ''),
            swiped: false
          }));
          this.setData({ allSongs: songs, loading: false });
          this.applyFilter();
        } else {
          this.setData({ loading: false });
          wx.showToast({ title: '加载失败', icon: 'none' });
        }
      },
      fail: (err) => {
        this.setData({ loading: false });
        wx.showToast({ title: '加载失败', icon: 'none' });
      }
    });
  },

  // 提取关键词，去掉括号内容
  extractKeyword: function (str) {
    if (!str) return '';
    return str.split(' (')[0].split('（')[0].trim();
  },

  // ==================== 搜索 ====================

  onSearchInput: function (e) {
    this.setData({ searchKeyword: e.detail.value });
    this.applyFilter();
  },

  clearSearch: function () {
    this.setData({ searchKeyword: '' });
    this.applyFilter();
  },

  // ==================== 视图切换 ====================

  switchTab: function (e) {
    const mode = e.currentTarget.dataset.mode;
    this.setData({ viewMode: mode });
    this.applyFilter();
  },

  // ==================== 筛选 + 分组 ====================

  applyFilter: function () {
    const { allSongs, searchKeyword, viewMode } = this.data;
    let filtered = allSongs;

    if (searchKeyword) {
      const keyword = searchKeyword.toLowerCase();
      filtered = filtered.filter(s => s.song_name.toLowerCase().includes(keyword));
    }

    if (viewMode === 'default') {
      this.setData({ displaySongs: filtered, groupedSongs: [] });
    } else {
      this.groupSongs(filtered, viewMode);
    }
  },

  groupSongs: function (songs, mode) {
    let groups = {};

    if (mode === 'vibe') {
      this.data.vibeOptions.forEach(v => { groups[v] = []; });
      songs.forEach(s => {
        const vibeKey = s.vibe.split(' (')[0].split('（')[0];
        if (groups[vibeKey]) groups[vibeKey].push(s);
      });
    } else if (mode === 'stage') {
      this.data.stageOptions.forEach(v => { groups[v] = []; });
      songs.forEach(s => {
        const stageKey = s.broadcast_stage.split(' (')[0].split('（')[0];
        if (groups[stageKey]) groups[stageKey].push(s);
      });
    }

    const grouped = Object.keys(groups)
      .filter(k => groups[k].length > 0)
      .map(k => ({ name: k, songs: groups[k], expanded: true }));

    this.setData({ groupedSongs: grouped, displaySongs: [] });
  },

  toggleGroup: function (e) {
    const name = e.currentTarget.dataset.name;
    const groupedSongs = this.data.groupedSongs.map(g => {
      if (g.name === name) g.expanded = !g.expanded;
      return g;
    });
    this.setData({ groupedSongs });
  },

  // ==================== 编辑弹窗 ====================

  showEdit: function (e) {
    const song = e.currentTarget.dataset.song;
    this.setData({
      showEditModal: true,
      editSong: song,
      formName: song.song_name,
      formVibe: song.vibe,
      formStage: song.broadcast_stage,
      nameExists: false
    });
  },

  hideEdit: function () {
    this.setData({ showEditModal: false, editSong: null });
  },

  onFormNameInput: function (e) {
    const name = e.detail.value;
    this.setData({ formName: name });
    this.checkDuplicate(name);
  },

  onFormVibeChange: function (e) {
    const value = e.currentTarget.dataset.value;
    this.setData({ formVibe: value });
  },

  onFormStageChange: function (e) {
    const value = e.currentTarget.dataset.value;
    this.setData({ formStage: value });
  },

  checkDuplicate: function (name) {
    if (!name || !name.trim()) {
      this.setData({ nameExists: false });
      return;
    }
    const normalized = this.normalizeName(name);
    const exists = this.data.allSongs.some(s =>
      this.normalizeName(s.song_name) === normalized &&
      s._id !== (this.data.editSong ? this.data.editSong._id : '')
    );
    this.setData({ nameExists: exists });
  },

  normalizeName: function (name) {
    return name.replace(/（.*?）/g, '').replace(/\(.*?\)/g, '').trim();
  },

  confirmEdit: function () {
    const { editSong, formName, formVibe, formStage, nameExists } = this.data;
    if (!editSong || !formName.trim() || nameExists) return;

    wx.showModal({
      title: '确认修改',
      content: `确定要保存对「${formName.trim()}」的修改吗？`,
      success: (res) => {
        if (res.confirm) {
          wx.showLoading({ title: '保存中...' });
          wx.cloud.callFunction({
            name: 'updateSong',
            data: {
              _id: editSong._id,
              song_name: formName.trim(),
              vibe: formVibe,
              broadcast_stage: formStage
            },
            success: (res) => {
              wx.hideLoading();
              if (res.result.success) {
                wx.showToast({ title: '保存成功', icon: 'success' });
                this.setData({ showEditModal: false, editSong: null });
                this.fetchSongs();
              } else {
                wx.showToast({ title: res.result.error, icon: 'none' });
              }
            },
            fail: () => {
              wx.hideLoading();
              wx.showToast({ title: '保存失败', icon: 'none' });
            }
          });
        }
      }
    });
  },

  // ==================== 删除歌曲 ====================

  deleteSong: function () {
    const { editSong } = this.data;
    if (!editSong) return;

    wx.showModal({
      title: '确认删除',
      content: `确定要删除「${editSong.song_name}」吗？`,
      success: (res) => {
        if (res.confirm) {
          wx.showLoading({ title: '删除中...' });
          wx.cloud.callFunction({
            name: 'deleteSong',
            data: { _id: editSong._id },
            success: (res) => {
              wx.hideLoading();
              if (res.result.success) {
                wx.showToast({ title: '已删除', icon: 'success' });
                this.setData({ showEditModal: false, editSong: null });
                this.fetchSongs();
              } else {
                wx.showToast({ title: res.result.error, icon: 'none' });
              }
            },
            fail: () => {
              wx.hideLoading();
              wx.showToast({ title: '删除失败', icon: 'none' });
            }
          });
        }
      }
    });
  },

  // ==================== 添加歌曲 ====================

  showAdd: function () {
    this.setData({
      showEditModal: true,
      editSong: null,
      formName: '',
      formVibe: '',
      formStage: '',
      nameExists: false
    });
  },

  confirmAdd: function () {
    const { formName, formVibe, formStage, nameExists } = this.data;
    if (!formName.trim() || nameExists) return;

    wx.showModal({
      title: '确认添加',
      content: `确定要添加「${formName.trim()}」到曲库吗？`,
      success: (res) => {
        if (res.confirm) {
          wx.showLoading({ title: '添加中...' });
          wx.cloud.callFunction({
            name: 'addSong',
            data: {
              song_name: formName.trim(),
              vibe: formVibe,
              broadcast_stage: formStage
            },
            success: (res) => {
              wx.hideLoading();
              if (res.result.success) {
                wx.showToast({ title: '添加成功', icon: 'success' });
                this.setData({ showEditModal: false });
                this.fetchSongs();
              } else {
                wx.showToast({ title: res.result.error, icon: 'none' });
              }
            },
            fail: () => {
              wx.hideLoading();
              wx.showToast({ title: '添加失败', icon: 'none' });
            }
          });
        }
      }
    });
  },

  // 弹窗内提交（添加或编辑）
  confirmSubmit: function () {
    if (this.data.editSong) {
      this.confirmEdit();
    } else {
      this.confirmAdd();
    }
  },

  stopPropagation: function () {}
});
