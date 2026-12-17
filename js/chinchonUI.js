import { dibujarNaipeHTML } from "./cartasSVG.js";
import { evaluarManoChinchon } from "./reglasChinchon.js";
import { sonidos } from "./sonidos.js";

export function crearChinchonUI({ onAccion }) {
  const $ = (id) => document.getElementById(id);

  let cartaSelIdx = null;
  let ultimaFrase = "";
  let ultimoTurno = null;

  $("btn-voz").onclick = () => {
    const mudo = sonidos.alternarSilencio();
    $("btn-voz").textContent = mudo ? "🔇 Mudo" : "🔊 Voz";
  };

  $("btn-revancha").onclick = () => onAccion({ tipo: "REVANCHA" });

  function renderizar(estado, miId, soyHost) {
    const esMiTurno = estado.turnoId === miId;
    const puedeRobar = esMiTurno && estado.faseTurno === "ROBAR";
    const puedeDescartar = esMiTurno && estado.faseTurno === "DESCARTAR";

    if (esMiTurno && ultimoTurno !== miId) sonidos.tuTurno();
    ultimoTurno = estado.turnoId;

    if (estado.fraseVoz && estado.fraseVoz !== ultimaFrase) {
      ultimaFrase = estado.fraseVoz;
      sonidos.hablar(estado.fraseVoz);
    }

    // 1. Marcador
    $("marcador-chinchon").innerHTML = estado.jugadores
      .map((j) => `
        <div class="tarjeta-puntaje ${j.id === estado.turnoId ? "activo" : ""} ${j.eliminado ? "eliminado" : ""}">
          <span class="nombre">${j.nombre}</span>
          <strong class="pts">${j.puntos}</strong>
        </div>
      `)
      .join("");

    // 2. Estado y Pilas (Mazo / Pozo)
    $("lbl-turno-chin").textContent = puedeRobar
      ? "🟢 TU TURNO: Robá una carta"
      : puedeDescartar
      ? "🟡 Elegí 1 carta para tirar o cortar"
      : estado.ultimoAviso;
    $("aviso-chin").textContent = estado.ultimoAviso;
    $("lbl-quedan-mazo").textContent = estado.quedanMazo;

    const pilaMazo = $("pila-mazo");
    const pilaPozo = $("pila-pozo");
    pilaMazo.classList.toggle("robable", puedeRobar);
    pilaPozo.classList.toggle("robable", puedeRobar && estado.topePozo !== null);

    $("contenedor-tope-pozo").innerHTML = estado.topePozo
      ? dibujarNaipeHTML(estado.topePozo, { chica: true })
      : `<div class="carta-dorso-mazo" style="background:rgba(0,0,0,0.3); border-style:dashed;">VACÍO</div>`;

    pilaMazo.onclick = () => {
      if (!puedeRobar) return;
      sonidos.tirarCarta();
      onAccion({ tipo: "ROBAR", origen: "MAZO" });
    };

    pilaPozo.onclick = () => {
      if (!puedeRobar || !estado.topePozo) return;
      sonidos.tirarCarta();
      onAccion({ tipo: "ROBAR", origen: "POZO" });
    };

    // 3. Info de juegos ligados en mano
    const ev = estado.evaluacion;
    $("info-juegos-mano").textContent = ev.esChinchon
      ? "🏆 ¡TENÉS CHINCHÓN! (Descartá la 8ª para ganar)"
      : `Cartas ligadas: ${ev.cartasLigadas}/7 • Puntos sueltos: ${ev.puntosSueltos}`;

    // 4. Dibujar Mano y Controles
    if (cartaSelIdx !== null && cartaSelIdx >= estado.misCartas.length) {
      cartaSelIdx = null;
    }

    const dibujarMano = () => {
      const cont = $("mis-cartas-chin");
      cont.innerHTML = estado.misCartas
        .map((c, idx) => {
          let html = dibujarNaipeHTML(c, { habilitada: true, seleccionada: idx === cartaSelIdx });
          if (ev.idsLigados.includes(c.id)) {
            html = html.replace('class="naipe', 'class="naipe ligada');
          }
          return html;
        })
        .join("");

      cont.querySelectorAll(".naipe").forEach((el, idx) => {
        el.onclick = () => {
          sonidos.seleccionar();
          cartaSelIdx = cartaSelIdx === idx ? null : idx;
          dibujarMano();
        };
      });

      const panelControles = $("controles-carta");
      if (cartaSelIdx === null) {
        panelControles.classList.add("oculto");
        return;
      }

      panelControles.classList.remove("oculto");
      const cartaElegida = estado.misCartas[cartaSelIdx];

      $("btn-mover-izq").disabled = cartaSelIdx === 0;
      $("btn-mover-der").disabled = cartaSelIdx === estado.misCartas.length - 1;

      $("btn-mover-izq").onclick = () => {
        const dest = cartaSelIdx - 1;
        cartaSelIdx = dest;
        onAccion({ tipo: "REORDENAR", idxA: dest + 1, idxB: dest });
      };

      $("btn-mover-der").onclick = () => {
        const dest = cartaSelIdx + 1;
        cartaSelIdx = dest;
        onAccion({ tipo: "REORDENAR", idxA: dest - 1, idxB: dest });
      };

      const btnDesc = $("btn-descartar");
      const btnCortar = $("btn-cortar");

      if (!puedeDescartar) {
        btnDesc.classList.add("oculto");
        btnCortar.classList.add("oculto");
      } else {
        btnDesc.classList.remove("oculto");
        btnDesc.textContent = `⬇️ Descartar ${cartaElegida.numero} de ${cartaElegida.palo}`;
        btnDesc.onclick = () => {
          sonidos.tirarCarta();
          const id = cartaElegida.id;
          cartaSelIdx = null;
          onAccion({ tipo: "DESCARTAR", cartaId: id });
        };

        // Evaluar si descartando ESTA carta puede cortar (≤ 5 puntos sueltos o Chinchón)
        const manoRestante = estado.misCartas.filter((_, i) => i !== cartaSelIdx);
        const sim = evaluarManoChinchon(manoRestante);
        if (sim.esChinchon || sim.puntosSueltos <= 5) {
          btnCortar.classList.remove("oculto");
          btnCortar.textContent = sim.esChinchon
            ? "🏆 ¡CANTAR CHINCHÓN!"
            : `✂️ ¡Cortar con ${sim.puntosSueltos} pts!`;
          btnCortar.onclick = () => {
            sonidos.canto();
            const id = cartaElegida.id;
            cartaSelIdx = null;
            onAccion({ tipo: "CORTAR", cartaId: id });
          };
        } else {
          btnCortar.classList.add("oculto");
        }
      }
    };

    dibujarMano();

    // 5. Victoria
    if (estado.ganadorPartida) {
      sonidos.victoria();
      $("modal-victoria").classList.remove("oculto");
      $("titulo-victoria").textContent = `🏆 ¡GANÓ ${estado.ganadorPartida.nombre.toUpperCase()}!`;
      $("detalle-victoria").textContent = `Puntaje final: ${estado.ganadorPartida.puntos} puntos`;
      $("btn-revancha").classList.toggle("oculto", !soyHost);
    } else {
      $("modal-victoria").classList.add("oculto");
    }
  }

  return { renderizar };
}
