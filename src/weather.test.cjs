const test = require('node:test');
const assert = require('node:assert/strict');
const { classifyWeather, classifyTime, localClock, readWeatherPreferences, WEATHER_URL } = require('./weather.js');
test('WMO precipitation takes priority over wind',()=>{
  assert.equal(classifyWeather(61,50),'rain');
  assert.equal(classifyWeather(95,42),'rain');
  assert.equal(classifyWeather(73,38),'snow');
  assert.equal(classifyWeather(45,45),'fog');
  assert.equal(classifyWeather(0,32),'wind');
  assert.equal(classifyWeather(3,12),'cloud');
  assert.equal(classifyWeather(0,12),'sunny');
});
test('local time picks dawn/day/sunset/night from local sun times',()=>{
  assert.equal(classifyTime(5*60+45,346,1135),3);
  assert.equal(classifyTime(12*60,346,1135),0);
  assert.equal(classifyTime(18*60+55,346,1135),1);
  assert.equal(classifyTime(23*60,346,1135),2);
  const clock=localClock(new Date('2026-12-31T01:00:00Z'));
  assert.equal(clock.minutes,22*60);
  assert.equal(clock.date,'2026-12-30');
});
test('fixed Edealina location and timezone in live weather URL',()=>{
  const u=new URL(WEATHER_URL);assert.equal(u.origin,'https://api.open-meteo.com');
  assert.equal(u.searchParams.get('timezone'),'America/Sao_Paulo');
  assert.equal(u.searchParams.get('latitude'),'-17.42315');
});

test('versioned preferences validate values and fail safely if storage is blocked',()=>{
  const saved={getItem:()=>JSON.stringify({version:1,timeMode:'3',weatherMode:'snow'})};
  assert.deepEqual(readWeatherPreferences(saved),{timeMode:'3',weatherMode:'snow'});
  const corrupt={getItem:()=>JSON.stringify({version:1,timeMode:'invalid',weatherMode:'evil'})};
  assert.deepEqual(readWeatherPreferences(corrupt),{timeMode:'auto',weatherMode:'auto'});
  assert.deepEqual(readWeatherPreferences({getItem(){throw Error('blocked');}}),{timeMode:'auto',weatherMode:'auto'});
});

test('aurora appears exactly for snow at night, including simulated weather',()=>{
  const {auroraIntensity}=require('./weather.js');
  for(const time of [0,1,2,3])for(const condition of ['sunny','cloud','rain','fog','snow','wind','dust'])
    assert.equal(typeof auroraIntensity==='function'?auroraIntensity(time,condition):0,time===2&&condition==='snow'?1:0);
});
