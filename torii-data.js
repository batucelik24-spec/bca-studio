/* Torii Gate — the cover is a visualisation. Only the state is confirmed. */
(() => {
  const cover = 'img/torii/gate-2240.webp';
  const project = {
    code: 'TOR', studio: false, name: 'Torii Gate', kind: 'Ahşap geçit',
    img: cover, thumb: 'img/torii/gate-640.webp',
    facts: [
      ['Konum', 'New Jersey, ABD'],
      ['Durum', 'İnşa edildi'],
      ['Malzeme', 'Ahşap'],
      ['Kapsam', 'Tasarım, imalat ve montaj kılavuzu']
    ],
    line: 'Dört paftalık bir kılavuzla inşa edilen ahşap geçit.',
    desc: [
      'Torii Gate için hazırladığımız kılavuz, atölyedeki ilk kesimden sahadaki son birleşime kadar ekibe yol gösterdi. Altı parça tipinin her birine bir harf verdik ve aynı harfi o parçanın kesim çiziminde kullandık.',
      'İki yuvarlak dikme yolu çerçeveliyor. Üst kirişin uçları hafifçe yükselirken altındaki düz kiriş, dikmelerin içinden geçerek iki yana uzanıyor.',
      'Ana kapı on bir parçadan oluşuyor. İlk iki paftada kesilecek yüzeyleri taramayla işaretledik. Üçüncü paftada parçaların birbirine hangi sırayla geçtiğini, son paftada ise geçidin iki yanına eklenebilen dört kısa dikmeyi gösterdik.'
    ]
  };
  const media = {
    [cover]: {
      width: 2240, height: 2524, caption: 'Torii Gate · Orman yolunda ahşap kapı görselleştirmesi',
      variants: [640, 1280, 2240].map(w => ['img/torii/gate-' + w + '.webp', w])
    }
  };
  media[project.thumb] = media[cover];
  const group = 'İmalat ve montaj kılavuzu';
  const titles = [
    ['Parça listesi ve üst kiriş', 'Parts list and lintel'],
    ['Kesim şablonları ve geçmeler', 'Cutting templates and joints'],
    ['Kapının montaj sırası', 'Gate assembly sequence'],
    ['Yan dikmeler ve yatay kayıtlar', 'Side posts and rails']
  ];
  const ddg = titles.map(([t], i) => {
    const base = 'img/torii/manual-' + (i + 1);
    const src = base + '-1600.webp';
    media[src] = {width: 1600, height: 900, caption: t,
      variants: [[base + '-800.webp', 800], [src, 1600]], original: base + '.jpg'};
    return {src, t, group, zoom: true};
  });
  window.BCATorii = {project, media, sheet: {info: [0], concept: [1], detail: [2], ddg}};
  Object.assign(window.BCA_EN = window.BCA_EN || {}, {
    [project.kind]: 'Timber gateway',
    'New Jersey, ABD': 'New Jersey, USA',
    'Durum': 'Status', 'İnşa edildi': 'Built', 'Malzeme': 'Material', 'Ahşap': 'Timber',
    'Kapsam': 'Scope', 'Tasarım, imalat ve montaj kılavuzu': 'Design and illustrated fabrication and assembly guide',
    [project.line]: 'A timber gateway built from a four-sheet guide.',
    [project.desc[0]]: 'Our guide for Torii Gate took the builders from the first cut in the workshop to the final joint on site. We gave each of the six types of components a letter and used it on the corresponding cutting drawing.',
    [project.desc[1]]: 'Two round posts frame the path. The ends of the lintel curve gently upwards. Below it, a straight beam passes through the posts and extends beyond them on either side.',
    [project.desc[2]]: 'Eleven pieces form the main gate. Hatching on the first two sheets marks the areas to cut away. The third sheet shows how the pieces fit together in sequence. The final sheet introduces four optional posts that flank the passage.',
    [media[cover].caption]: 'Torii Gate · Visualisation of the timber gate on a woodland path',
    [group]: 'Fabrication and assembly guide',
    ...Object.fromEntries(titles),
    'Tam boyutta aç ↗': 'Open full size ↗'
  });
})();
