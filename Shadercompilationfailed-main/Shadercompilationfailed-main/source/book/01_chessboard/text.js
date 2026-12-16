// 棋盘迷宫（level1.html）的 G 小册子页面。顺序 = 小册子里的翻页顺序。
// img = 同一文件夹里的图片；cap = 照片下面的手写小字；title = 标题；text = 正文（一段一行，用 [ ] 包起来可以写好几段）。
// en = 英文版，zh = 中文版。<kbd>E</kbd> 会显示成按键的样子。
SCF_BOOK.add('level1', {
  moons: {
    img: 'moons.jpg',
    cap: { en: 'a moon', zh: '月亮' },
    title: { en: 'Moons', zh: '月亮' },
    text: { en: 'See a moon? Walk up to it and press <kbd>E</kbd> to collect it.', zh: '看到月亮了吗？走过去按 <kbd>E</kbd> 收集它。' },
  },
  window: {
    img: 'window.jpg',
    cap: { en: 'a window', zh: '窗户' },
    title: { en: 'The rooms behind the windows', zh: '窗户后面的房间' },
    text: { en: 'Explore the rooms behind the windows&hellip; if you can figure out how to get in.', zh: '探索窗户后面的房间……如果你能想出怎么进去的话。' },
  },
  stairs: {
    img: 'stairs.jpg',
    cap: { en: 'mini stairs', zh: '迷你楼梯' },
    title: { en: 'Mini stairs', zh: '迷你楼梯' },
    text: { en: 'Walk into one of these mini stairs crouched down (hold <kbd>C</kbd>) and you shrink. Do it again to grow back. Small, you fit where you could not before.',
            zh: '蹲着（按住 <kbd>C</kbd>）走进这种迷你楼梯，你就会变小。再走一次就变回来。变小了，就能钻进以前进不去的地方。' },
  },
  wallstairs: {
    img: 'wallstairs.jpg',
    cap: { en: 'stairs on the wall', zh: '墙上的楼梯' },
    title: { en: 'Stairs up the wall', zh: '墙上的楼梯' },
    text: { en: 'Walk up the big stairs on the wall and keep going: they turn you over, and the ceiling becomes your floor.', zh: '走上墙上的大楼梯，一直往前走：它会把你翻过来，天花板就变成了你的地板。' },
  },
  // 最后一页现在还不能读：每个字都变成了问号（故意的）
  bigmoon: {
    img: 'bigmoon.jpg',
    cap: '??? ???? ???????',
    title: '??? ???? ???????',
    text: '???? ??? ???? ??? ?????, ?????? ??? ????? ?? ??? ??? ?????, ?????? ??? ?????? ????. ???? ?? (?? ????) ??????? ?? ???????, ??? ????? ??.',
  },
});
