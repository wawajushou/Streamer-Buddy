App({
  onLaunch: function () {
    if (wx.cloud) {
      wx.cloud.init({
        env: 'cloud1-d9gwml0o8125def3c',
        traceUser: true
      });
    }
    this.initNavMetrics();
  },

  initNavMetrics: function () {
    try {
      const windowInfo = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync();
      const menuRect = wx.getMenuButtonBoundingClientRect ? wx.getMenuButtonBoundingClientRect() : null;
      const statusBarHeight = windowInfo.statusBarHeight || 20;
      let navContentHeight = 44;
      let menuTop = statusBarHeight + 6;
      let menuHeight = 32;
      let menuRightGap = 16;

      if (menuRect && menuRect.height) {
        menuTop = menuRect.top;
        menuHeight = menuRect.height;
        const gap = Math.max(4, menuRect.top - statusBarHeight);
        navContentHeight = menuRect.height + gap * 2;
        menuRightGap = (windowInfo.windowWidth || 375) - menuRect.left + 12;
      }

      this.globalData.navMetrics = {
        statusBarHeight,
        navContentHeight,
        navTotalHeight: statusBarHeight + navContentHeight,
        menuTop,
        menuHeight,
        menuRightGap,
        safeBottom: windowInfo.safeArea
          ? Math.max(0, windowInfo.screenHeight - windowInfo.safeArea.bottom)
          : 0
      };
    } catch (e) {
      this.globalData.navMetrics = {
        statusBarHeight: 20,
        navContentHeight: 44,
        navTotalHeight: 64,
        menuTop: 26,
        menuHeight: 32,
        menuRightGap: 100,
        safeBottom: 0
      };
    }
  },

  globalData: {
    navMetrics: null
  }
});
