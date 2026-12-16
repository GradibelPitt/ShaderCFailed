// 游乐场 / 泳池（playroom.html）的 G 小册子页面。顺序 = 翻页顺序。
// img = 同一文件夹里的图片；cap = 照片下面的手写小字；title = 标题；text = 正文（[ ] 里每个引号是一段）。en = 英文，zh = 中文。
SCF_BOOK.add('playroom', {
  balls: {
    img: 'balls.jpg',
    cap: { en: 'the ball pit', zh: '球池' },
    title: { en: 'Balls', zh: '彩球' },
    text: {
      en: ['This was your favorite place to play when you were little.',
           'Walk up to a ball and press <kbd>E</kbd> (or left click) to pick it up, then <kbd>E</kbd> again to throw it.',
           'Have fun throwing balls into different places!'],
      zh: ['这是你小时候最喜欢玩的地方。',
           '走到彩球跟前按 <kbd>E</kbd>（或鼠标左键）把它捡起来，再按一次 <kbd>E</kbd> 把它扔出去。',
           '把彩球扔到各种地方去，玩得开心！'],
    },
  },
  slide: {
    img: 'slide.jpg',
    cap: { en: 'the slide', zh: '滑梯' },
    title: { en: 'The slide', zh: '滑梯' },
    text: { en: 'Stand on a slide, or look at one up close, and press <kbd>E</kbd> to ride it down.', zh: '站到滑梯上，或者凑近看着它，按 <kbd>E</kbd> 就能滑下去。' },
  },
  tube: {
    img: 'tube.jpg',
    cap: { en: 'the low pink tube', zh: '低矮的粉色管道' },
    title: { en: 'The pink tube', zh: '粉色管道' },
    text: { en: 'There is more to this room than it looks. Look low, look in corners.', zh: '这个房间没有看上去那么简单。往低处看，往角落里看。' },
  },
  pool: {
    img: 'pool.jpg',
    cap: { en: 'the pool', zh: '泳池' },
    title: { en: 'The pool', zh: '泳池' },
    text: { en: 'The water is warm. Swim anywhere you like; <kbd>Space</kbd> takes you up, <kbd>C</kbd> down.', zh: '水是温的。想游到哪儿就游到哪儿；<kbd>Space</kbd> 往上，<kbd>C</kbd> 往下。' },
  },
});
