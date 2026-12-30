// Phần giới thiệu dài trên trang chi tiết. Đây là chữ tĩnh của giao diện, không nằm trong bảng products:
// tên, giá, mô tả ngắn và ảnh vẫn chỉ có một nguồn là CSDL. Khóa là tên tệp ảnh.
const VILLAGE = {
  batTrang: ['Bát Tràng', 'Ceramics', 'south-east of central Hanoi, on the Red River',
    'Records mention this pottery village as early as the fourteenth century.'],
  haThai: ['Hạ Thái', 'Lacquer', 'in the south of Hanoi',
    'Whole families here work in lacquer, from bowls and trays to paintings.'],
  nguXa: ['Ngũ Xã', 'Bronze casting', 'beside Trúc Bạch Lake in central Hanoi',
    'The name means five communes, after the five places its first bronze casters came from.'],
  chuyenMy: ['Chuyên Mỹ', 'Mother-of-pearl inlay', 'in the south of Hanoi',
    'Inlayers here cut each piece of shell to sit in its groove with no gap around it.'],
  quatDong: ['Quất Động', 'Embroidery', 'in the south of Hanoi',
    'By tradition the craft came here with Lê Công Hành, a seventeenth-century envoy honoured as the father of Vietnamese embroidery.'],
  vanPhuc: ['Vạn Phúc', 'Silk weaving', 'in the south-west of Hanoi',
    'On the bank of the Nhuệ River, the village traces its silk weaving back more than a thousand years.'],
  phuVinh: ['Phú Vinh', 'Rattan and bamboo weaving', 'in the south-west of Hanoi',
    'For more than four hundred years people here have woven rattan and bamboo into baskets, trays and furniture.'],
}
const DETAILS = {
  'crackle-vase': [VILLAGE.batTrang, 'Glazed ceramic',
    'The fine lines are not damage. The glaze shrinks more than the clay as the kiln cools, so it splits into a net of small cracks, and no two vases come out with the same pattern.',
    'Wipe with a soft damp cloth. Avoid sudden changes of temperature.'],
  'lacquer-box': [VILLAGE.haThai, 'Lacquered wood',
    'Lacquer goes on in thin coats. Each coat has to dry and be rubbed smooth before the next one, and the flowers and gold scrolls are painted by hand on the finished black ground.',
    'Dust with a dry soft cloth. Keep away from direct sun and heat.'],
  'incense-burner': [VILLAGE.nguXa, 'Cast bronze',
    'Molten bronze is poured into a clay mould, then the surface is filed, chased and polished by hand. Smoke from the incense rises through the openings in the lid.',
    'Let it cool before emptying the ash. Polish with a dry cloth, not with water.'],
  'jewellery-box': [VILLAGE.chuyenMy, 'Wood with mother-of-pearl inlay',
    'The pattern is drawn first, then the pieces are cut to shape, set into grooves in the wood and sanded level, so the surface feels flat under your hand.',
    'Dust with a dry soft cloth. Do not soak or leave in direct sun.'],
  embroidery: [VILLAGE.quatDong, 'Silk thread on silk',
    'The picture is stitched entirely by hand. Threads in close shades are laid side by side, which gives the petals and leaves their soft change of colour.',
    'Frame behind glass. Keep dry and away from direct sun.'],
  'blue-vase': [VILLAGE.batTrang, 'Glazed porcelain',
    'The cobalt blue is painted onto the raw body before glazing. It looks grey at that point and only turns blue in the heat of the kiln.',
    'Wipe with a soft damp cloth. Lift by the body, not by the neck.'],
  'silk-scarf': [VILLAGE.vanPhuc, 'Mulberry silk',
    'Silk is spun from the cocoons of silkworms fed on mulberry leaves. It is light, feels cool in summer and still keeps you warm in winter.',
    'Hand wash in cool water with mild soap. Dry in the shade and iron on low.'],
  'tea-tray': [VILLAGE.chuyenMy, 'Wood with inlay',
    'Small pieces are cut to shape and fitted together into a star pattern, then the whole surface is sanded level and sealed so that cups stand steady on it.',
    'Wipe dry straight after use. Do not put in a dishwasher.'],
  'rattan-basket': [VILLAGE.phuVinh, 'Split rattan',
    'Rattan canes are split into thin strips and soaked until they bend without breaking. The basket is then woven from the base up and finished with a wrapped rim.',
    'Dust with a soft brush. Keep dry to prevent mould.'],
}

export function detailsOf(product) {
  const found = DETAILS[product.image_url.split('/').pop().replace(/\.\w+$/, '')]
  if (!found) return null
  const [[village, craft, place, note], material, story, care] = found
  return { village, craft, place, note, material, story, care }
}
