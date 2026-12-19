// The two public hall levels share one model. The current floor still owns
// navigation, camera anchors and picks. Explicit route and management stacks
// have their own presentation and are never extended with an extra level.
const hall = ['2F', '3F'];
export function floorView({site, floor, paired, requested, placement}) {
  const explicit = Array.isArray(requested) && requested.length > 0;
  const available = site === 'S202103' && hall.includes(floor) && !explicit && !placement;
  const active = available && paired;
  const floors = explicit ? requested : active ? hall : [floor];
  return {floors, active, available, translucent: explicit && floors.length > 1};
}

// In the original station model the ceiling *above* 3F is indexed under
// 4F. Use only the enclosure from the Commons geometry, never 4F shops or
// 4F data. Its lowest upper slab is at 36.19 + 11.26 m ellipsoid height.
// Hysteresis avoids repeatedly restyling tiles near the camera threshold.
export function insideHall(height, wasInside=false) {
  return height >= 35 && height < (wasInside ? 47.25 : 46.75);
}
const exterior = [
  ['4F','F03CL',10], ['4F','F04WL',5], ['4F','F04PL',1],
  ['4F','F04FL',1], ['RF','F04CL',4],
];
export const hallShell = exterior.flatMap(([floor,prefix,count]) =>
  Array.from({length:count},(_,i)=>[floor, prefix+String(i+1).padStart(3,'0')]));
export const hallShellRules = hallShell.map(([floor,model])=>[
  `\${FLOOR} === '${floor}' && \${MODEL_NAME} === '${model}'`,true
]);

// Shared controls on the standalone viewer and the visitor's map header.
export function createFloorViewControl(before, onSelect) {
  const group = document.createElement('div');
  group.className = 'floor-view-choice';
  group.hidden = true;
  group.setAttribute('role', 'group');
  group.setAttribute('aria-label', '서울역 층 표시 방식');
  const buttons = ['한 층', '2·3층 입체'].map((name, i) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = name;
    button.title = i ? '2층과 3층을 실제 높이로 함께 보기' : '선택한 층만 보기';
    button.dataset.floorView = i ? 'paired' : 'single';
    button.addEventListener('click', () => onSelect(i === 1));
    group.append(button);
    return button;
  });
  before.before(group);
  return ({available, active}) => {
    group.hidden = !available;
    buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(active === (i === 1))));
  };
}
