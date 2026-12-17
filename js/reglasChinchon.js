const PALOS = ["espada", "basto", "oro", "copa"];
const NUMEROS = Array.of(1, 2, 3, 4, 5, 6, 7, 10, 11, 12);

// Índice correlativo en baraja española (1..7, luego 10->8, 11->9, 12->10) para detectar escaleras
function obtenerOrdenEscalera(numero) {
  if (numero === 10) return 8;
  if (numero === 11) return 9;
  if (numero === 12) return 10;
  return numero;
}

function obtenerValorPuntos(numero) {
  return numero >= 10 ? 10 : numero;
}

export function crearMazoChinchon() {
  const cartas = [];
  for (const palo of PALOS) {
    for (const numero of NUMEROS) {
      cartas.push({
        id: `${numero}-${palo}`,
        numero,
        palo,
        ordenEsc: obtenerOrdenEscalera(numero),
        puntos: obtenerValorPuntos(numero)
      });
    }
  }
  for (let i = cartas.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [cartas[i], cartas[j]] = [cartas[j], cartas[i]];
  }
  return cartas;
}

// Encuentra la mejor combinación de piernas y escaleras (mínimo 3 cartas) para dejar la menor cantidad de puntos sueltos
export function evaluarManoChinchon(mano) {
  // Detectar Chinchón puro (7 cartas del mismo palo en escalera)
  if (mano.length === 7) {
    const mismoPalo = mano.every((c) => c.palo === mano[0].palo);
    const ordenadas = [...mano].sort((a, b) => a.ordenEsc - b.ordenEsc);
    const esEscalera7 = mismoPalo && ordenadas.every((c, i) => i === 0 || c.ordenEsc === ordenadas[i - 1].ordenEsc + 1);
    if (esEscalera7) {
      return { esChinchon: true, puntosSueltos: 0, idsLigados: mano.map((c) => c.id), cartasLigadas: 7 };
    }
  }

  // Generar todos los grupos válidos de 3 o 4 cartas (piernas o escaleras)
  const gruposValidos = [];
  const n = mano.length;

  // Combinaciones de tamaño 3 y 4
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      for (let k = j + 1; k < n; k++) {
        const tri = [mano[i], mano[j], mano[k]];
        if (esGrupoValido(tri)) gruposValidos.push(tri);

        for (let l = k + 1; l < n; l++) {
          const cuad = [mano[i], mano[j], mano[k], mano[l]];
          if (esGrupoValido(cuad)) gruposValidos.push(cuad);
        }
      }
    }
  }

  // Buscar el subconjunto disjunto de grupos que minimiza los puntos sueltos
  let mejorResultado = {
    esChinchon: false,
    puntosSueltos: mano.reduce((acc, c) => acc + c.puntos, 0),
    idsLigados: [],
    cartasLigadas: 0
  };

  function buscar(idx, usadosSet) {
    const sueltas = mano.filter((c) => !usadosSet.has(c.id));
    const pts = sueltas.reduce((acc, c) => acc + c.puntos, 0);
    if (pts < mejorResultado.puntosSueltos || (pts === mejorResultado.puntosSueltos && usadosSet.size > mejorResultado.cartasLigadas)) {
      mejorResultado = {
        esChinchon: false,
        puntosSueltos: pts,
        idsLigados: Array.from(usadosSet),
        cartasLigadas: usadosSet.size
      };
    }

    for (let g = idx; g < gruposValidos.length; g++) {
      const grupo = gruposValidos[g];
      if (grupo.every((c) => !usadosSet.has(c.id))) {
        grupo.forEach((c) => usadosSet.add(c.id));
        buscar(g + 1, usadosSet);
        grupo.forEach((c) => usadosSet.delete(c.id));
      }
    }
  }

  buscar(0, new Set());
  return mejorResultado;
}

function esGrupoValido(cartas) {
  // Pierna: 3 o 4 cartas del mismo número
  const mismoNumero = cartas.every((c) => c.numero === cartas[0].numero);
  if (mismoNumero) return true;

  // Escalera: 3 o 4 cartas del mismo palo consecutivas
  const mismoPalo = cartas.every((c) => c.palo === cartas[0].palo);
  if (!mismoPalo) return false;

  const ord = [...cartas].sort((a, b) => a.ordenEsc - b.ordenEsc);
  return ord.every((c, i) => i === 0 || c.ordenEsc === ord[i - 1].ordenEsc + 1);
}
