// Reference implementations remain as native test oracle and fail-safe host fallback.
// Blood is used first in production builds; DOM/render/physics orchestration stays unchanged.
#[cfg(all(feature="blood-game",target_arch="wasm32"))]
use wasm_bindgen::prelude::*;
#[cfg(all(feature="blood-game",target_arch="wasm32"))]
#[wasm_bindgen]
extern "C" {
    #[wasm_bindgen(js_name=bloodFlight)]
    pub(crate) fn blood_flight(op:u32,state:Vec<f64>,args:Vec<f64>)->Vec<f64>;
    #[wasm_bindgen(js_name=bloodWorldSetup)]
    pub(crate) fn blood_world_setup(world:Vec<f64>,roads:Vec<f64>)->bool;
    #[wasm_bindgen(js_name=bloodWorldDynamic)]
    pub(crate) fn blood_world_dynamic(world:Vec<f64>)->bool;
    #[wasm_bindgen(js_name=bloodWorldQuery)]
    pub(crate) fn blood_world_query(op:u32,args:Vec<f64>)->Vec<f64>;
    #[wasm_bindgen(js_name=bloodGroundStep)]
    fn blood_ground(st: Vec<f64>, mode:u32, dt:f64, gas:f64, steering:f64, space:u32) -> Vec<f64>;
    #[wasm_bindgen(js_name=bloodJumpStep)]
    fn blood_jump(st: Vec<f64>, mode:u32, dt:f64, space:u32) -> Vec<f64>;
    #[wasm_bindgen(js_name=bloodCatStep)]
    fn blood_cat(st: Vec<f64>, dt:f64, space:u32, support:f64) -> Vec<f64>;
    #[wasm_bindgen(js_name=bloodPolygonContact)]
    pub(crate) fn blood_polygon_contact(rings: Vec<f64>, x:f64, z:f64, radius:f64) -> Vec<f64>;
    #[wasm_bindgen(js_name=bloodPolygonSolid)]
    pub(crate) fn blood_polygon_solid(rings: Vec<f64>, x:f64, z:f64) -> i32;
}
pub(crate) fn ground(st:&mut [f64;8], mode:u8, dt:f64, gas:f64, steering:f64, space:bool) {
    #[cfg(all(feature="blood-game",target_arch="wasm32"))] {
        let result=blood_ground(st.to_vec(),mode as u32,dt,gas,steering,space as u32);
        if result.len()==8 { st.copy_from_slice(&result); return; }
    }
    let target=if mode==1&&space {0.} else if gas>=0. {
        gas*match mode {2=>2.4,3=>4.3,4=>5.2,_=>6.0}
    } else { gas*match mode {2=>1.0,3=>1.8,4=>2.2,_=>3.0} };
    let response=if target.abs()<0.01 {1.-(-7.*dt).exp()} else {1.-(-2.5*dt).exp()};
    st[3]+=(target-st[3])*response;
    let direction=if st[3].abs()>0.15 { st[3].signum() } else { 1. };
    st[2]+=steering*direction*(0.8+1.7*(st[3].abs()/6.).clamp(0.,1.))*dt;
    let(s,c)=st[2].sin_cos();st[4]=-s*st[3];st[5]=-c*st[3];
    st[0]=(st[0]+st[4]*dt).clamp(-254.,254.);st[1]=(st[1]+st[5]*dt).clamp(-222.,222.);
}
pub(crate) fn jump(st:&mut [f64;3],mode:u8,dt:f64,space:bool){
    #[cfg(all(feature="blood-game",target_arch="wasm32"))] {
        let result=blood_jump(st.to_vec(),mode as u32,dt,space as u32);
        if result.len()==3 { st.copy_from_slice(&result);return; }
    }
    let (duration,peak)=if mode==2 {(0.8,0.65)} else {(0.55,0.43)};
    if dt>0. {if space&&st[1]==0.&&st[0]<=0. {st[0]=duration;}
        st[1]=space as u8 as f64;st[0]=(st[0]-dt).max(0.);}
    let phase=st[0]/duration;st[2]=0.105+4.*peak*phase*(1.-phase);
}
pub(crate) fn cat(st:&mut [f64;4],dt:f64,space:bool,support:f64){
    #[cfg(all(feature="blood-game",target_arch="wasm32"))] {
        let result=blood_cat(st.to_vec(),dt,space as u32,support);
        if result.len()==4 { st.copy_from_slice(&result);return; }
    }
    let old=st[0];st[0]=old.max(0.105);
    if dt>0. {if space&&st[3]==0.&&st[2]!=0. {st[2]=0.;st[1]=8.2;}
        st[3]=space as u8 as f64;
        if st[2]==0. { st[1]-=11.*dt; st[0]+=st[1]*dt;
            if st[1]<=0.&&st[0]<=support&&old>=support-0.02 {st[0]=support;st[2]=1.;st[1]=0.;}
            else if st[0]<0.105 {st[0]=0.105;st[2]=1.;st[1]=0.;}
        }
    }
}
