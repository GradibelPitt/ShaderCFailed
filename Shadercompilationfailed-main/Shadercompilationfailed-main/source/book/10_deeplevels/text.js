// 黑塔深渊里的七个战斗关卡（deeplevels.js）的 G 小册子页面：每关一页（lv-0 到 lv-6，照片 lv-0.jpg ... lv-6.jpg），
// 每关第二页都是 fights（“什么在打你”）。注意：2026-12-13 起这七关已经从流程里拿掉了，这些页现在玩不到，留着备用。
// img = 同一文件夹里的图片；cap = 照片下面的手写小字；title = 标题；text = 正文（[ ] 里每个引号是一段）。en = 英文，zh = 中文。
SCF_BOOK.add('deeplevels', {
  'lv-0': {
    img: 'lv-0.jpg',
    cap: { en: 'shoot house', zh: '射击屋' },
    title: { en: 'Shoot house', zh: '射击屋' },
    text: { en: ['Three ways up to the door: the long lane on the left (something at the end of it sees all of it), the rooms down the middle, the boxes on the right. They cross over twice.', 'When nothing is left alive here, the way out opens: a door full of light, or a pad on the floor.'],
            zh: ['通往那扇门有三条路：左边的长走道（尽头有个东西能看清整条路）、中间的一串房间、右边的箱子。三条路交叉两次。', '这里什么活物都不剩的时候，出口就会打开：一扇满是光的门，或者地上的一块踏板。'] },
  },
  'lv-1': {
    img: 'lv-1.jpg',
    cap: { en: 'container yard', zh: '集装箱堆场' },
    title: { en: 'Container yard', zh: '集装箱堆场' },
    text: { en: ['A small yard packed with containers. They come out of the hatches in the corners, wave after wave; gunners take the tops of the tall stacks. The ramp in the middle takes you up onto the centre box.', 'When nothing is left alive here, the way out opens: a door full of light, or a pad on the floor.'],
            zh: ['一个塞满集装箱的小堆场。它们从角落的舱口一波接一波地出来；枪手会占据高高的箱堆顶上。中间的坡道能让你爬上中央的箱子。', '这里什么活物都不剩的时候，出口就会打开：一扇满是光的门，或者地上的一块踏板。'] },
  },
  'lv-2': {
    img: 'lv-2.jpg',
    cap: { en: 'twin houses', zh: '双子屋' },
    title: { en: 'Twin houses', zh: '双子屋' },
    text: { en: ['A street between two houses facing each other, a wrecked bus in the middle. Gunners take the upstairs windows; the stairs up are round the back of each house. More come over the back fences.', 'When nothing is left alive here, the way out opens: a door full of light, or a pad on the floor.'],
            zh: ['两栋面对面的房子中间夹着一条街，街中间有辆撞毁的公交车。枪手占据楼上的窗户；上楼的楼梯在每栋房子后面。更多的会从后面的篱笆翻过来。', '这里什么活物都不剩的时候，出口就会打开：一扇满是光的门，或者地上的一块踏板。'] },
  },
  'lv-3': {
    img: 'lv-3.jpg',
    cap: { en: 'the pit', zh: '深坑' },
    title: { en: 'The pit', zh: '深坑' },
    text: { en: ['A sunken yard, pipes, scaffolding, and a tower in the middle with stairs round the outside of it. Something on top of the tower watches the whole pit. The way out is at the top.', 'When nothing is left alive here, the way out opens: a door full of light, or a pad on the floor.'],
            zh: ['一个下沉的院子，管道、脚手架，中间一座外面绕着楼梯的塔。塔顶上有个东西盯着整个深坑。出口在最上面。', '这里什么活物都不剩的时候，出口就会打开：一扇满是光的门，或者地上的一块踏板。'] },
  },
  'lv-4': {
    img: 'lv-4.jpg',
    cap: { en: 'the facility', zh: '设施' },
    title: { en: 'The facility', zh: '设施' },
    text: { en: ['A grid of rooms and the doors between them. The doors open as you come; the red ones not until the rooms before them are clear. Turrets in the ceilings, crawlers in the vents.', 'When nothing is left alive here, the way out opens: a door full of light, or a pad on the floor.'],
            zh: ['一格一格的房间，房间之间有门。你走近门就会开；红色的门要等前面的房间清空才开。天花板上有炮塔，通风管里有爬行者。', '这里什么活物都不剩的时候，出口就会打开：一扇满是光的门，或者地上的一块踏板。'] },
  },
  'lv-5': {
    img: 'lv-5.jpg',
    cap: { en: 'ascension', zh: '攀升' },
    title: { en: 'Ascension', zh: '攀升' },
    text: { en: ['Platforms over nothing, narrow bridges and ramps between them, climbing to the way out. Fall and you are back where you last stood safe, the worse for it. Turrets guard the long bridge; a marksman the high one.', 'When nothing is left alive here, the way out opens: a door full of light, or a pad on the floor.'],
            zh: ['虚空之上的平台，之间是窄桥和坡道，一路往上通向出口。掉下去会回到你上次站稳的地方，但要吃点亏。炮塔守着那座长桥；一个狙击手守着那座高桥。', '这里什么活物都不剩的时候，出口就会打开：一扇满是光的门，或者地上的一块踏板。'] },
  },
  'lv-6': {
    img: 'lv-6.jpg',
    cap: { en: 'the long hangar', zh: '长机库' },
    title: { en: 'The long hangar', zh: '长机库' },
    text: { en: ['A hangar a hundred metres long: crates and two wrecks down the floor, a catwalk along each wall (the ramps up are part way along), a gantry across the far end. The marksmen up there can see the whole floor. The way out is on the gantry.', 'When nothing is left alive here, the way out opens: a door full of light, or a pad on the floor.'],
            zh: ['一座一百米长的机库：地上有箱子和两架残骸，两边墙上各有一条高架走道（上去的坡道在半路），最远端横着一座龙门架。上面的狙击手能看到整个地面。出口在龙门架上。', '这里什么活物都不剩的时候，出口就会打开：一扇满是光的门，或者地上的一块踏板。'] },
  },
  fights: {
    title: { en: 'What fights you', zh: '什么在打你' },
    text: { en: '<b>Runners</b> and <b>brutes</b> come at you with their hands: the head is the place to shoot. <b>Gunners</b> aim (a red line, a bright visor) and fire three bolts: be somewhere else. <b>Marksmen</b> hold a red line on you that turns white before the shot: put a wall in the way. <b>Turrets</b> wind up and fire bursts. <b>Crawlers</b> run at you and go off: shoot them first, or jump clear.',
            zh: '<b>奔跑者</b>和<b>蛮兵</b>会空手冲过来：打头。<b>枪手</b>会瞄准（一道红线、发亮的面罩），然后射出三发光弹：别待在原地。<b>狙击手</b>会用红线锁住你，红线变白就开枪：让墙挡在中间。<b>炮塔</b>会先蓄力再连射。<b>爬行者</b>冲向你然后自爆：先打掉它们，或者跳开。' },
  },
});
