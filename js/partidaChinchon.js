import { crearMazoChinchon, evaluarManoChinchon } from "./reglasChinchon.js";

export function crearPartidaChinchon({ jugadoresLobby, puntosLimite = 100 }) {
  const estado = {
    puntosLimite,
    jugadores: jugadoresLobby.map((j) => ({
      id: j.id,
      nombre: j.nombre,
      avatar: j.avatar,
      puntos: 0,
      eliminado: false
    })),
    indiceRepartidor: 0,
    turnoActual: 0,
    faseTurno: "ROBAR", // "ROBAR" | "DESCARTAR"
    mazo: [],
    pozo: [],
    manosPrivadas: new Map(), // playerId -> [cartas]
    ultimoAviso: "",
    fraseVoz: "",
    ganadorPartida: null
  };

  function siguienteJugadorActivo(desdeIdx) {
    let idx = (desdeIdx + 1) % estado.jugadores.length;
    while (estado.jugadores[idx].eliminado) {
      idx = (idx + 1) % estado.jugadores.length;
    }
    return idx;
  }

  function iniciarRonda() {
    estado.mazo = crearMazoChinchon();
    estado.manosPrivadas.clear();

    estado.jugadores.forEach((j) => {
      if (!j.eliminado) {
        estado.manosPrivadas.set(j.id, estado.mazo.splice(0, 7));
      } else {
        estado.manosPrivadas.set(j.id, []);
      }
    });

    estado.pozo = [estado.mazo.pop()];
    estado.turnoActual = siguienteJugadorActivo(estado.indiceRepartidor);
    estado.faseTurno = "ROBAR";
    const jug = estado.jugadores[estado.turnoActual];
    estado.ultimoAviso = `Nueva mano. Turno de ${jug.nombre} para robar`;
  }

  function reciclarPozoSiHaceFalta() {
    if (estado.mazo.length > 0) return;
    const topePozo = estado.pozo.pop();
    estado.mazo = estado.pozo.sort(() => Math.random() - 0.5);
    estado.pozo = [topePozo];
  }

  function robarCarta(playerId, origen) {
    const jug = estado.jugadores[estado.turnoActual];
    if (!jug || jug.id !== playerId || estado.faseTurno !== "ROBAR") return false;

    let cartaRobada = null;
    if (origen === "POZO") {
      if (estado.pozo.length === 0) return false;
      cartaRobada = estado.pozo.pop();
    } else {
      reciclarPozoSiHaceFalta();
      cartaRobada = estado.mazo.pop();
    }

    estado.manosPrivadas.get(playerId).push(cartaRobada);
    estado.faseTurno = "DESCARTAR";
    estado.fraseVoz = "";
    estado.ultimoAviso = `${jug.nombre} robó del ${origen === "POZO" ? "pozo" : "mazo"}. Debe descartar o cortar`;
    return true;
  }

  function reordenarMano(playerId, idxA, idxB) {
    const mano = estado.manosPrivadas.get(playerId);
    if (!mano || idxA < 0 || idxB < 0 || idxA >= mano.length || idxB >= mano.length) return false;
    [mano[idxA], mano[idxB]] = [mano[idxB], mano[idxA]];
    estado.fraseVoz = "";
    return true;
  }

  function descartarOCortar(playerId, cartaId, quiereCortar) {
    const jug = estado.jugadores[estado.turnoActual];
    if (!jug || jug.id !== playerId || estado.faseTurno !== "DESCARTAR") return false;

    const mano = estado.manosPrivadas.get(playerId);
    const idx = mano.findIndex((c) => c.id === cartaId);
    if (idx === -1) return false;

    // Simular cómo queda la mano de 7 cartas sin la carta descartada
    const manoRestante = mano.filter((c) => c.id !== cartaId);
    const evalFinal = evaluarManoChinchon(manoRestante);

    if (quiereCortar) {
      if (!evalFinal.esChinchon && evalFinal.puntosSueltos > 5) return false;

      // Efectuar descarte y cerrar ronda
      const [cartaTirada] = mano.splice(idx, 1);
      estado.pozo.push(cartaTirada);

      if (evalFinal.esChinchon) {
        estado.ganadorPartida = jug;
        estado.ultimoAviso = `🏆 ¡CHINCHÓN DE ${jug.nombre.toUpperCase()}! Ganó el partido`;
        estado.fraseVoz = `¡Chinchón! Ganó ${jug.nombre} el partido`;
        return true;
      }

      // Calcular puntos de todos en la ronda
      const resumenRonda = [];
      estado.jugadores.forEach((j) => {
        if (j.eliminado) return;
        const ev = evaluarManoChinchon(estado.manosPrivadas.get(j.id));
        if (j.id === playerId) {
          // Si ligó las 7 cartas (0 sueltas sin escalera de 7), resta 10 puntos
          const delta = ev.puntosSueltos === 0 ? -10 : ev.puntosSueltos;
          j.puntos += delta;
          resumenRonda.push(`${j.nombre}: ${delta >= 0 ? "+" + delta : delta}`);
        } else {
          j.puntos += ev.puntosSueltos;
          resumenRonda.push(`${j.nombre}: +${ev.puntosSueltos}`);
        }

        if (j.puntos > estado.puntosLimite) {
          j.eliminado = true;
        }
      });

      const vivos = estado.jugadores.filter((j) => !j.eliminado);
      if (vivos.length === 1) {
        estado.ganadorPartida = vivos[0];
        estado.ultimoAviso = `🏆 ¡Ganó ${vivos[0].nombre}! (${resumenRonda.join(" | ")})`;
        estado.fraseVoz = `Cortó ${jug.nombre}. ¡Ganó ${vivos[0].nombre} el partido!`;
        return true;
      }

      estado.ultimoAviso = `✂️ Cortó ${jug.nombre} -> ${resumenRonda.join(" | ")}`;
      estado.fraseVoz = `Cortó ${jug.nombre} con ${evalFinal.puntosSueltos} puntos`;
      estado.indiceRepartidor = siguienteJugadorActivo(estado.indiceRepartidor);
      iniciarRonda();
      return true;
    }

    // Descarte normal sin cortar
    const [cartaTirada] = mano.splice(idx, 1);
    estado.pozo.push(cartaTirada);
    estado.turnoActual = siguienteJugadorActivo(estado.turnoActual);
    estado.faseTurno = "ROBAR";
    estado.fraseVoz = "";
    const sig = estado.jugadores[estado.turnoActual];
    estado.ultimoAviso = `${jug.nombre} tiró ${cartaTirada.numero} de ${cartaTirada.palo}. Turno de ${sig.nombre}`;
    return true;
  }

  function procesarAccion(playerId, accion) {
    if (accion.tipo === "ROBAR") return robarCarta(playerId, accion.origen);
    if (accion.tipo === "REORDENAR") return reordenarMano(playerId, accion.idxA, accion.idxB);
    if (accion.tipo === "DESCARTAR") return descartarOCortar(playerId, accion.cartaId, false);
    if (accion.tipo === "CORTAR") return descartarOCortar(playerId, accion.cartaId, true);
    if (accion.tipo === "REVANCHA") {
      estado.jugadores.forEach((j) => {
        j.puntos = 0;
        j.eliminado = false;
      });
      estado.ganadorPartida = null;
      estado.indiceRepartidor = 0;
      iniciarRonda();
      estado.fraseVoz = "Nueva partida de Chinchón";
      return true;
    }
    return false;
  }

  function obtenerEstadoParaJugador(playerId) {
    const misCartas = estado.manosPrivadas.get(playerId) || [];
    const evaluacion = evaluarManoChinchon(misCartas);
    const jugTurno = estado.jugadores[estado.turnoActual];

    return {
      jugadores: estado.jugadores,
      turnoId: jugTurno?.id,
      faseTurno: estado.faseTurno,
      misCartas,
      evaluacion,
      topePozo: estado.pozo[estado.pozo.length - 1] || null,
      quedanMazo: estado.mazo.length,
      puntosLimite: estado.puntosLimite,
      ultimoAviso: estado.ultimoAviso,
      fraseVoz: estado.fraseVoz ? `${estado.fraseVoz} #${Date.now()}` : "",
      ganadorPartida: estado.ganadorPartida
    };
  }

  iniciarRonda();

  return {
    procesarAccion,
    obtenerEstadoParaJugador
  };
}
