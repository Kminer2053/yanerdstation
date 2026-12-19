import assert from 'node:assert/strict';
import {AVATAR_IDS,DEFAULT_AVATAR_ID,WARDROBE,validTraveler,wardrobeChoices,baseTraveler,dressTraveler,avatarStyle} from '../src/commons-avatar-styles.js';
import {rememberedCharacter} from '../src/commons-adventure.js';
for(const id of AVATAR_IDS){
  assert.equal(dressTraveler(id,{}),id);assert.equal(baseTraveler(id),id);
  for(const [field,values] of Object.entries(WARDROBE)){
    for(const [i,value] of values.entries()){
      const dressed=dressTraveler(id,{[field]:i+1});
      assert(validTraveler(dressed));assert.equal(avatarStyle({character:dressed})[field],value);
      assert.equal(rememberedCharacter({getItem:()=>dressed}),dressed);
      assert.equal(baseTraveler(dressed),id);assert.equal(dressTraveler(id,wardrobeChoices(dressed)),dressed);
    }
  }
  for(const [i,carry] of WARDROBE.carry.entries()){
    const style=avatarStyle({character:dressTraveler(id,{carry:i+1})});
    for(const item of WARDROBE.carry.slice(1))assert.equal(style[item],carry===item);
  }
}
for(const id of [null, [], {}, '', 'staff','adult-man~1','adult-man~1zzzzzzzzzzzzzzz','child-boy~1000000000000000a','adult-man~2000000000000000']){
  assert(!validTraveler(id));assert.equal(rememberedCharacter({getItem:()=>id}),DEFAULT_AVATAR_ID);
}
console.log('PASS: 여섯 여행자, 15개 설정, 가방 선택, 저장·복원, 잘못된 선택 제한');
