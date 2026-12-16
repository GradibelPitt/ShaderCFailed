// 黑塔楼顶（towertop.html）的 G 小册子页面。顺序 = 翻页顺序。缆车页一直只有照片，text 是空的。
// img = 同一文件夹里的图片；cap = 照片下面的手写小字；title = 标题；text = 正文（[ ] 里每个引号是一段）。en = 英文，zh = 中文。
SCF_BOOK.add('towertop', {
  spire: {
    img: 'spire.jpg',
    cap: { en: 'the spire', zh: '尖塔' },
    title: { en: 'The Spire', zh: '尖塔' },
    text: {
      en: ['The top of the Black Tower. Towers on every side, as far as you can see.', 'All the light in the sky comes from one of them.',
           '<kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd> to walk, hold <kbd>Shift</kbd> to run.'],
      zh: ['黑塔的塔顶。四面八方都是塔，一眼望不到头。', '天上所有的光都来自其中一座。',
           '<kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd> 走路，按住 <kbd>Shift</kbd> 跑。'],
    },
  },
  car: {
    img: 'car.jpg',
    cap: { en: 'the cable car', zh: '缆车' },
    title: { en: 'The cable car', zh: '缆车' },
    text: { en: '', zh: '' },
  },
  door: {
    img: 'door.jpg',
    cap: { en: 'the door', zh: '门' },
    title: { en: 'The door', zh: '门' },
    text: { en: '<kbd>E</kbd> to open.', zh: '按 <kbd>E</kbd> 打开。' },
  },
});
