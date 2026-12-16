// 黑塔（blacktower.html）的 G 小册子页面。顺序 = 翻页顺序（拿到手枪后才有 lift 页）。
// img = 同一文件夹里的图片；cap = 照片下面的手写小字；title = 标题；text = 正文（[ ] 里每个引号是一段）。en = 英文，zh = 中文。
SCF_BOOK.add('blacktower', {
  tower: {
    img: 'tower.jpg',
    cap: { en: 'the black tower', zh: '黑塔' },
    title: { en: 'The Black Tower', zh: '黑塔' },
    text: {
      en: ['A tower full of sleepers. Thousands of them, all dreaming.', 'One of the pods is open, and empty.',
           '<kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd> to walk, hold <kbd>Shift</kbd> to run, <kbd>Space</kbd> to jump. The walkway goes up, and down, as far as you like.'],
      zh: ['一座满是沉睡者的塔。成千上万个，全都在做梦。', '其中一个舱是开着的，里面是空的。',
           '<kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd> 走路，按住 <kbd>Shift</kbd> 跑，<kbd>Space</kbd> 跳。走道往上往下，想走多远就走多远。'],
    },
  },
  lift: {
    img: 'lift.jpg',
    cap: { en: 'the lift', zh: '升降机' },
    title: { en: 'The lift', zh: '升降机' },
    text: {
      en: ['Hold left click to fire: it is fully automatic and never needs reloading. Hold right click to aim down the sights.',
           'The lift is at the middle, on the platform past each bridge. <kbd>E</kbd> at its panel calls it.',
           'The great black things on the wall pay you no attention.'],
      zh: ['按住鼠标左键开火：全自动，永远不用换弹。按住鼠标右键瞄准。',
           '升降机在中间，每座桥过去的平台上。在它的面板前按 <kbd>E</kbd> 呼叫它。',
           '墙上那些巨大的黑色东西不会理你。'],
    },
  },
});
