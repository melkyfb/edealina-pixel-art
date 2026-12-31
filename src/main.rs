mod flight;
use flight::{Flight, PLACES};
use gloo_events::{EventListener, EventListenerOptions};
use wasm_bindgen::prelude::*;
use web_sys::{Element, HtmlDialogElement, HtmlInputElement, HtmlSelectElement};
use yew::prelude::*;

#[wasm_bindgen]
extern "C" {
    #[wasm_bindgen(js_name=startScene)]
    fn start_scene(tick: &JsValue, locate: &JsValue, obstacles: &JsValue);
    #[wasm_bindgen(js_name=setLight)]
    fn light(i: usize);
    #[wasm_bindgen(js_name=resizeScene)]
    fn resize();
}

#[function_component(App)]
fn app() -> Html {
    let flight = use_mut_ref(Flight::default);
    let place = use_node_ref();
    let period = use_state(|| 1usize);
    let mode = use_state(|| 0u8);
    let grounded = *mode != 0;
    let pixel = use_state(|| "0".to_string());
    let dialog = use_node_ref();
    {
        let f = flight.clone();
        let selected = place.clone();
        let restore_mode = mode.clone();
        use_effect_with((), move |_| {
            let window = web_sys::window().unwrap();
            f.borrow_mut().go(0);
            if let Some(el) = selected.cast::<HtmlSelectElement>() {
                el.set_selected_index(0);
            }
            let sim = f.clone();
            let tick =
                Closure::<dyn FnMut(f64) -> Vec<f64>>::new(move |dt| sim.borrow_mut().step(dt));
            let restore_flight = f.clone();
            let restore_selected = selected.clone();
            let locate =
                Closure::<dyn FnMut(f64, f64, f64, f64, u8)>::new(move |x, z, y, yaw, m| {
                    let ok = restore_flight.borrow_mut().restore(x, z, y, yaw, m);
                    restore_mode.set(if ok { m } else { 0 });
                    if let Some(el) = restore_selected.cast::<HtmlSelectElement>() {
                        el.set_selected_index(if ok { PLACES.len() as i32 } else { 0 });
                    }
                });
            let obstacle_flight = f.clone();
            let obstacles = Closure::<dyn FnMut(Vec<f64>)>::new(move |rows| {
                obstacle_flight.borrow_mut().set_obstacles(rows)
            });
            start_scene(tick.as_ref(), locate.as_ref(), obstacles.as_ref());
            let down = f.clone();
            let press = EventListener::new_with_options(
                &window,
                "keydown",
                EventListenerOptions::enable_prevent_default(),
                move |ev| {
                    let e = ev.unchecked_ref::<KeyboardEvent>();
                    if e.ctrl_key() || e.alt_key() || e.meta_key() {
                        return;
                    }
                    let key = e.key().to_lowercase();
                    if key.starts_with("arrow")
                        && matches!(
                            e.target()
                                .and_then(|t| t.dyn_into::<Element>().ok())
                                .map(|el| el.tag_name())
                                .as_deref(),
                            Some("INPUT" | "SELECT")
                        )
                    {
                        return;
                    }
                    if matches!(
                        key.as_str(),
                        "arrowup" | "arrowdown" | "arrowleft" | "arrowright" | " "
                    ) {
                        e.prevent_default();
                    }
                    if key == "r" {
                        selected
                            .cast::<HtmlSelectElement>()
                            .unwrap()
                            .set_selected_index(0);
                        down.borrow_mut().go(0);
                    } else {
                        down.borrow_mut().keys.insert(key);
                    }
                },
            );
            let up = f.clone();
            let release = EventListener::new_with_options(
                &window,
                "keyup",
                EventListenerOptions::enable_prevent_default(),
                move |ev| {
                    let e = ev.unchecked_ref::<KeyboardEvent>();
                    if e.key() == " " && up.borrow().keys.contains(" ") {
                        e.prevent_default();
                    }
                    up.borrow_mut().keys.remove(&e.key().to_lowercase());
                },
            );
            let blur = EventListener::new(&window, "blur", move |_| f.borrow_mut().keys.clear());
            move || drop((press, release, blur, tick, locate, obstacles))
        });
    }
    let switch_mode = {
        let f = flight.clone();
        let state = mode.clone();
        Callback::from(move |e: Event| {
            let select = e.target_unchecked_into::<HtmlSelectElement>();
            let i = select.selected_index();
            if (0..=4).contains(&i) {
                f.borrow_mut().set_mode(i as u8);
                state.set(i as u8);
            }
            let _ = select.blur();
        })
    };
    let jump = {
        let f = flight.clone();

        Callback::from(move |e: Event| {
            let select = e.target_unchecked_into::<HtmlSelectElement>();
            let i = select.selected_index() as usize;
            if i < PLACES.len() {
                f.borrow_mut().go(i);
            }
            let _ = select.blur();
        })
    };
    let filter = {
        let p = pixel.clone();
        Callback::from(move |e: InputEvent| {
            p.set(e.target_unchecked_into::<HtmlInputElement>().value());
            resize();
        })
    };
    let pad = |key: &'static str, label: &'static str| {
        let f = flight.clone();
        let g = f.clone();
        let down = Callback::from(move |e: PointerEvent| {
            let el = e.current_target().unwrap().unchecked_into::<Element>();
            let _ = el.set_pointer_capture(e.pointer_id());
            f.borrow_mut().keys.insert(key.into());
        });
        let up = Callback::from(move |_: PointerEvent| {
            g.borrow_mut().keys.remove(key);
        });
        html! {<button data-k={key} aria-label={if key==" " {"Pular"} else {key}} onpointerdown={down} onlostpointercapture={up.clone()} onpointerup={up.clone()} onpointercancel={up}>{label}</button>}
    };
    let modal = |open: bool| {
        let d = dialog.clone();
        Callback::from(move |_: MouseEvent| {
            let el = d.cast::<HtmlDialogElement>().unwrap();
            if open {
                let _ = el.show_modal();
            } else {
                el.close();
            }
        })
    };
    html! {<>
    <canvas id="view"/>
    <header><img width="42" alt="" src={concat!("data:image/svg+xml,",include_str!("icon.svg")).replace("#","%23")}/><div>{"Edealina"}<small>{"GOIÁS · BRASIL"}</small></div></header>
    <select id="vehicle" aria-label="Veículo" onchange={switch_mode}>
    {for ["🚁 Drone","🚗 Gol branco","🐴 Cavalo","🐶 Cachorro","🐱 Gato"].into_iter().enumerate().map(|(i,label)|html!{<option value={i.to_string()} selected={*mode==i as u8}>{label}</option>})}
    </select>
    <select id="dest" ref={place} aria-label="Ir para" onchange={jump}>{for PLACES.iter().map(|(name,_)|html!{<option>{*name}</option>})}<option disabled=true>{"Localização atual"}</option></select>
    <div id="street"/><a id="credit" href="https://www.openstreetmap.org/copyright" target="_blank">{"© OpenStreetMap contributors · ODbL"}</a><a id="building-credit" href="https://github.com/microsoft/GlobalMLBuildingFootprints" target="_blank">{"Edificações: Microsoft · CDLA 2.0"}</a>
    <nav>{for [("☀","Dia"),("◒","Pôr do sol"),("☾","Noite")].into_iter().enumerate().map(|(i,(icon,name))|{
    let p=period.clone();
    html!{<button aria-label={name} class={classes!((*period==i).then_some("on"))} onclick={Callback::from(move |_|{p.set(i);light(i);})}>{icon}<span>{format!(" {name}")}</span></button>}
    })}</nav>
    <aside><canvas id="map" width="308" height="308"/><div>{if grounded {"VEL "} else {"ALT "}}<b id="alt"/></div></aside>
    <section>{"Pixel art"}<b id="val">{format!("{}%",*pixel)}</b><input aria-label="Pixel art" id="pix" type="range" value={(*pixel).clone()} oninput={filter}/></section>
    <article>{if grounded {html!{<><kbd>{"W/S ↑↓"}</kbd>{match *mode {2=>"Cavalgar/recuar",3|4=>"Correr/recuar",_=>"Acelerar/recuar"}}<kbd>{"A/D ←→"}</kbd>{"Virar"}<kbd>{"Espaço"}</kbd>{if *mode>=2 {"Pular"}else{"Frear"}}</>}} else {html!{<><kbd>{"W A S D"}</kbd>{"Mover"}<kbd>{"Q E"}</kbd>{"Girar"}<kbd>{"↑ ↓"}</kbd>{"Altura"}</>}}}<button onclick={modal(true)}>{"? Ajuda"}</button></article>
    <footer><div class="pad"><i/>{pad("w","▲")}<i/>{pad("a","◀")}{pad("s","▼")}{pad("d","▶")}</div><div class="pad">{pad("q","↶")}{pad("arrowup",if grounded {"▲"}else{"＋"})}{pad("e","↷")}{if *mode>=2 {pad(" ","↟")} else {html!{<i/>}}}{pad("arrowdown",if grounded {"▼"}else{"−"})}</div></footer>
    <dialog id="help" ref={dialog.clone()}>{if grounded {match *mode {2=>"W / ↑ · Cavalgar; S / ↓ · Recuar",3|4=>"W / ↑ · Correr; S / ↓ · Recuar",_=>"W / ↑ · Acelerar; S / ↓ · Ré"}} else {"W / S · Avançar e recuar"}}<br/>{if grounded {"A / D ou ← / → · Virar"}else{"A / D · Deslocar para os lados"}}<br/>{"Q / E ou ← / → · Girar"}<br/>{if *mode>=2 {"Espaço · Pular"} else if grounded {"Espaço · Frear"}else{"↑ / ↓ · Subir e descer"}}<br/>{"R · Voltar ao início"}<br/>{"Arraste na tela · Olhar ao redor; C · Centralizar câmera"}<br/><button class="on" onclick={modal(false)}>{"Continuar"}</button></dialog>
    </>}
}
fn main() {
    yew::Renderer::<App>::new().render();
}
