# 微信小程序 Design Engineering & 动效细节指南 (Skill Specification)

> **版本**: 1.0.0  
> **灵感来源**: Emil Kowalski (`emilkowalski/skills`) 设计工程哲学  
> **适用范围**: 微信小程序 (WXSS / WXML / JS) 高级 UI 重构与细节打磨  

---

## 1. 核心设计工程原则 (Core Principles)

### 1.1 物理触觉反馈 (Tactile Physical Feedback)
* **原则**：任何可交互元素（按钮、卡片、列表行）在被按下时，都必须提供接近真实物理按键的回弹与下压感。
* **规范**：
  * 使用贝塞尔曲线 `cubic-bezier(0.25, 1, 0.5, 1)`（模拟 Apple 阻尼弹簧）。
  * 按压缩放比例控制在 `scale(0.96)` ~ `scale(0.98)`。
  * **必须配合 Transition**：基类样式必须声明 `transition: transform 0.25s ease, opacity 0.25s ease;`，防止松开触控时元素硬弹回。

### 1.2 动效节制与空间上下文 (Animation Discipline)
* **原则**：动效必须服务于**空间上下文 (Spatial Context)** 或**操作反馈**，严禁为了炫技而做无意义动画。
* **规范**：
  * 动效时长严格控制在 `150ms ~ 300ms` 之间。
  * 数据的出现/切换应遵循自然的流体走向（如从下往上微幅渐现 `fade-in-up` 8-12px）。
  * 严禁全屏闪烁重绘或无序的拉伸变形。

### 1.3 多层柔和弥散阴影 (Multi-Layer Soft Shadows)
* **原则**：拒绝单层、高对比度的硬黑阴影（如 `box-shadow: 0 4px 10px rgba(0,0,0,0.2)`）。
* **规范**：
  * 使用低饱和度、大弥散半径的卡片阴影：`0 8px 24px rgba(0, 0, 0, 0.04)`。
  * 页面底层背景采用 iOS 经典浅灰 `#F2F2F7`，卡片采用纯白 `#FFFFFF`，通过微阴影构建天然的悬浮层次。

### 1.4 微排版美学 (Micro-Typography)
* **原则**：排版不仅关乎字体选择，更关乎**字距 (Tracking)** 与**字重 (Weight)** 的对比。
* **规范**：
  * **数字专用字体**：温度、排名、数量等大数字统一优先使用 `SF Pro Display` (`var(--font-number)`).
  * **大标题紧缩**：20px 以上的大标题强制施加 `letter-spacing: -1rpx` ~ `-4rpx`。
  * **正文呼吸感**：辅助文字降低色彩对比度（使用 `#8E8E93`），保持页面空间张力。

### 1.5 布局稳定性 (Layout Stability in WXSS)
* **原则**：微信小程序环境下的横向/纵向布局容易因 CSS 兼容性问题导致坍塌。
* **规范**：
  * 横向多行滚动列表（如 3 行横向歌单）：必须使用 `inline-grid` 配合 `scroll-view (scroll-x)`：
    ```css
    .scroll-container { white-space: nowrap; }
    .grid-wrapper { display: inline-grid; grid-template-rows: repeat(3, 110rpx); grid-auto-flow: column; }
    ```

---

## 2. 全局 Design Tokens (小程序推荐规范)

```css
page {
  /* 色彩系统 */
  --bg-base: #F2F2F7;
  --bg-card: #FFFFFF;
  --text-primary: #1C1C1E;
  --text-secondary: #8E8E93;
  --divider-color: rgba(60, 60, 67, 0.1);
  
  /* Apple 系统语义色 */
  --system-blue: #007AFF;
  --system-green: #34C759;
  --system-orange: #FF9500;
  --system-red: #FF3B30;

  /* 字体栈 */
  --font-family: "SF Pro Text", "SF Pro Display", -apple-system, BlinkMacSystemFont, "PingFang SC", "Helvetica Neue", "Microsoft YaHei", sans-serif;
  --font-number: "SF Pro Display", "Helvetica Neue", -apple-system, "Microsoft YaHei", sans-serif;

  /* 动效曲线与阴影 */
  --ease-spring: cubic-bezier(0.25, 1, 0.5, 1);
  --shadow-soft: 0 8px 24px rgba(0, 0, 0, 0.04);
  --radius-lg: 24px;
  --radius-md: 16px;
}

/* 全局交互基类与微动效 */
.interactive-item {
  transition: transform 0.25s var(--ease-spring), opacity 0.25s ease;
}

.active-scale {
  transform: scale(0.96) !important;
  opacity: 0.82 !important;
}
```

---

## 3. 常见交互模式与 WXSS 实现代码

### 3.1 物理按压反馈
```xml
<!-- WXML -->
<view class="card-item interactive-item" hover-class="active-scale">
  <text class="card-title">卡片内容</text>
</view>
```

### 3.2 列表平滑渐现动画 (Fade-In-Up)
```css
/* WXSS */
@keyframes fadeInUp {
  from {
    opacity: 0;
    transform: translateY(16rpx);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

.animate-fade-in-up {
  animation: fadeInUp 0.3s cubic-bezier(0.16, 1, 0.3, 1) forwards;
}
```

### 3.3 图标 Mask 动态染色
```css
.icon-masked {
  width: 48rpx;
  height: 48rpx;
  background-color: var(--system-blue);
  -webkit-mask-repeat: no-repeat;
  -webkit-mask-size: contain;
  -webkit-mask-position: center;
  -webkit-mask-image: url("data:image/svg+xml,...");
}
```

---

## 4. 审视清单 (Design Engineering Checklist)

在审视或编写小程序 UI 时，对照以下标准检查：
- [ ] 所有 `hover-class="active-scale"` 的元素，其基类样式是否包含了 `transition`？
- [ ] 大标题是否设置了 `letter-spacing: -1rpx`？
- [ ] 页面阴影是否过于深硬？是否采用了 `--shadow-soft`？
- [ ] 列表加载/展开时是否有超出的纵向滚动条或布局突变？
- [ ] 数字是否使用了 `--font-number` 字体变量？
