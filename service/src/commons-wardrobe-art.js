// Original wardrobe pictograms. Keep the option order aligned with WARDROBE.
// The label belongs to the button, so the drawings are always decorative.
const navy='#10283b',cream='#fff0ce',gold='#ffc360',mint='#87e2d5',coral='#ff937d';
const path=(d,fill,stroke='none',width=2)=>`<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${width}"/>`;
const line=(d,stroke=navy,width=2)=>path(d,'none',stroke,width);
const dot=(x,y,r,fill)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`;
const box=(x,y,w,h,r,fill)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}"/>`;
const off=art=>`<g opacity=".74">${art}</g>`+line('M6 34 34 6',navy,6)+line('M6 34 34 6',coral,3.3);
const star=(x,y,r,fill)=>`<g transform="translate(${x} ${y}) scale(${r/10})">`+
 path('M0-10Q1.6-1.6 10 0Q1.6 1.6 0 10Q-1.6 1.6-10 0Q-1.6-1.6 0-10',fill)+'</g>';

// All six cuts share the same facial proportions for easy comparison.
const face=dot(10,23,3,cream)+dot(30,23,3,cream)+
 path('M9 20Q9 9 20 9T31 20V24C31 32 25 35 20 35S9 32 9 24Z',cream)+
 dot(15.5,23.5,1.55,navy)+dot(24.5,23.5,1.55,navy)+line('M17 29Q20 32 23 29',navy,1.7);
const locks=path('M8 23C5 13 10 5 20 5C30 5 35 13 32 23Q28 21 26 15Q21 20 10 19L9 23Z',gold,navy,1.5);
const cuts=[
 face+path('M8 23Q3 13 10 8L8 5L15 6L19 2L23 5Q36 4 32 23L29 20L27 15L23 18L21 15L17 18L14 15L11 17L10 22Z',gold,navy,1.6),
 face+path('M8 23C3 19 5 6 16 5Q21 2 25 6Q35 6 32 23L29 20L25 13C22 18 13 20 10 19L9 22Z',gold,navy,1.6)+
 line('M25 7Q23 11 16 14',navy,1.8),
 path('M5 33C8 25 0 4 20 4C39 4 32 24 35 33Q20 37 5 33Z',gold)+
 path('M10 31Q8 24 10 15H30Q32 24 30 31L26 35H14Z',navy)+
 face+path('M8 23L7 16Q7 6 20 6T33 16L32 24L29 19H24L22 15L21 19H11L10 23Z',gold)+line('M11 19H21L22 15L24 19H29',navy,1.6),
 dot(20,8,6.8,gold)+line('M13 10Q20 7 27 10',navy,4.5)+line('M13 10Q20 7 27 10',mint,2.3)+
 face+path('M9 24C5 17 9 10 20 10C31 10 35 17 31 24Q28 21 27 19Q22 20 17 15Q15 20 10 21Z',gold,navy,1.5),
 path('M9 14Q3 14 3 22L1 30Q10 32 10 22ZM31 14Q37 14 37 22L39 30Q30 32 30 22Z',gold)+
 face+locks+dot(7.5,16,2.6,coral)+dot(32.5,16,2.6,coral),
 face+path('M8 24Q3 15 10 9C6 7 12 2 18 5L15 1Q22 2 26 6C33 5 36 17 32 23L29 21Q29 11 20 11Q11 11 11 21Z',mint,navy,1.6)+
 line('M10 16Q12 8 18 8M25 9L28 12',cream,2.1)
];
const glasses=line('M3 15L6 18M34 18L37 15M17 19Q20 16 23 19',gold,3.2)+
 [11,29].map(x=>dot(x,21,8.4,gold)+dot(x,21,5.8,navy)+line(`M${x-3} 21q.5-3 3-3`,mint,2)).join('');
const moustache=path('M20 16C13 8 10 27 3 17C2 29 16 31 20 24C24 31 38 29 37 17C30 27 27 8 20 16Z',gold)+
 line('M13 21L16 19M24 19L27 21',cream,1.8);
const trousers=path('M10 5H30L33 35H22L20 18L18 35H7Z',mint)+
 line('M10 10H30M20 10V14M14 11Q14 15 10 16M26 11Q26 15 30 16M8 30H18M22 30H32')+dot(20,7.5,1.5,navy);
const skirt=path('M12 6H28L29 12L37 31Q20 37 3 31L11 12Z',coral)+box(11,6,18,5,1.4,gold)+
 line('M11 12H29M15 15L11 31M20 15V32M25 15L29 31');
const luggage=line('M15 16V5Q15 3 17 3H23Q25 3 25 5V16',cream,2.5)+
 box(7,12,26,22,4,gold)+line('M11 35V37M29 35V37',cream,3.8)+
 line('M13 15V30M27 15V30M19 15V30')+
 path('M19 21L30 18L32 25L21 28Z',mint,navy,1.6);
const backpack=line('M15 10V8Q15 4 20 4T25 8V10',cream,2.6)+box(4,21,32,12,3,gold)+
 path('M8 32V20Q8 9 20 9T32 20V32Q32 36 28 36H12Q8 36 8 32Z',mint,navy,2)+
 box(12,23,16,9,2,navy)+line('M14 26H26',cream,1.7)+path('M20 12L24 16L20 20L16 16Z',gold,navy,1.6);
const handbag=line('M12 18V13Q12 5 20 5T28 13V18',cream,3)+
 path('M8 14H32L36 31Q36 35 32 35H8Q4 35 4 31Z',coral)+
 line('M7 19Q20 30 33 19')+box(16,20,8,9,2,navy)+box(18,22,4,5,1,gold);
const cap=dot(17,7,2.8,cream)+path('M4 25V21C4 4 28 2 31 21L30 25Z',mint)+
 line('M16 8Q11 12 12 23')+star(21,16,5.7,navy)+
 path('M4 24Q16 20 31 22L38 29C38 32 31 34 25 31L15 27H5Z',gold,navy,1.7);
const beanie=dot(20,7,5,cream)+path('M6 28Q6 10 20 10T34 28Z',coral)+
 line('M12 22Q12 17 15 14M20 13V22M28 22Q28 17 25 14',navy,1.8)+
 box(4,23,32,12,4,navy)+box(5,25,30,9,2,gold)+box(23,26.5,7,6,1.5,navy);
const scarf=path('M11 15H21L16 33L6 31Z',mint)+line('M8 31L7 34M12 32L11 35M16 33L15 36',mint,2.3)+
 path('M18 15L28 14L33 32L21 35Z',coral,navy)+line('M22 34L23 37M26 33L27 36M30 32L31 35',coral,2.3)+
 line('M21 29L30 27',cream,2.4)+path('M6 8Q21 4 34 8L32 18Q19 24 7 17Z',gold,navy)+line('M11 11Q19 14 29 11');
const options={
 hairStyle:cuts,glasses:[off(glasses),glasses],moustache:[off(moustache),moustache],
 skirt:[trousers,skirt],carry:[off(luggage),luggage,backpack,handbag],
 hat:[off(cap),cap,beanie],scarf:[off(scarf),scarf],
};
const fields={
 hairStyle:cuts[2],
 hair:path('M9 33C28 33 13 9 35 9C21 1 12 7 12 18Q12 29 4 28Z',gold)+
  path('M12 35C30 34 17 15 33 12C26 20 36 36 12 35Z',mint)+star(7,10,5.7,cream),
 skin:dot(7,21,4,gold)+dot(33,21,4,gold)+dot(20,20,15,cream)+
  line('M11 15L15 14M25 14L29 15',navy,1.8)+dot(14,20,1.8,navy)+dot(26,20,1.8,navy)+
  dot(10.5,24,2.5,coral)+dot(29.5,24,2.5,coral)+line('M16 27Q20 31 24 27'),
 glasses,moustache,
 coat:path('M14 6H26L33 10L38 29L31 31L29 22V35H11V22L9 31L2 29L7 10Z',gold)+
  path('M14 5L20 15L26 5L30 12L20 19L10 12Z',cream,navy)+
  line('M20 18V35M12 26L16 24M24 24L28 26M10 15L11 22M30 15L29 22'),
 shirt:path('M13 5Q20 12 27 5L33 8L38 17L31 21L29 17V35H11V17L9 21L2 17L7 8Z',cream)+
  line('M12 6Q20 18 28 6M12 28H28M12 32H28',navy,2)+path('M21 16H28V21L24.5 23L21 21Z',coral),
 skirt,trousers,
 shoes:path('M5 9H14L17 14L22 9L27 19Q29 21 35 22Q38 23 38 30H3Z',coral)+
  path('M3 25Q13 29 37 26V32Q32 35 3 33Z',cream,navy,1.7)+
  line('M16 16L21 13M19 20L24 17M23 23L27 20',navy,2.1)+star(10,19,5,cream),
 carry:luggage,
 bag:path('M6 8H25L36 19V31H6Q3 31 3 28V11Q3 8 6 8Z',mint)+
  dot(29,22,3,navy)+line('M29 22Q38 23 37 14Q37 8 32 11',cream,2.4)+
  box(7,12,6,15,1.5,navy)+box(15,12,6,15,1.5,coral),
 hat:cap,scarf,
 accent:star(16,21,16,gold)+star(30,10,8,mint)+star(30,31,5.5,cream)+dot(7,8,2,cream)
};
export function garmentIcon(field,index){
 const choice=Number.isInteger(index)?options[field]?.[index]:undefined;
 const art=Object.hasOwn(fields,field)?choice??fields[field]:'';
 return `<svg xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false" width="40" height="40" viewBox="0 0 40 40" fill="none" stroke-linecap="round" stroke-linejoin="round">${art}</svg>`;
}
