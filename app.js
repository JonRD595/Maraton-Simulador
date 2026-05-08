const VELOCIDAD_BASE_MS = 7000 / 3600; // 7 km/h en m/s
const META_METROS = 10000;

// Intentar cargar participantes previos de localStorage para persistencia
const participantesGuardados = localStorage.getItem('maraton_datos_v2');
const participantesIniciales = participantesGuardados ? JSON.parse(participantesGuardados) : [];

const estado = {
  participantes: participantesIniciales,
  idTemporizador: null,
  enEjecucion: false,
  carreraIniciada: false,
  marcaTiempoInicio: null,
  ultimoTic: null,
  factorVelocidad: 1,
};

const formulario = document.getElementById('registro-form');
const entradas = {
  cedula: document.getElementById('cedula'),
  nombre: document.getElementById('nombre'),
  municipio: document.getElementById('municipio'),
  edad: document.getElementById('edad'),
};
const listaAsistencia = document.getElementById('lista-asistencia');
const cuerpoTabla = document.getElementById('tabla-participantes');
const entradaHora = document.getElementById('hora-inicio');
const selectorVelocidad = document.getElementById('velocidad');
const btnIniciar = document.getElementById('btn-iniciar');
const btnDetener = document.getElementById('btn-detener');
const btnReanudar = document.getElementById('btn-reanudar');
const btnReiniciar = document.getElementById('btn-reiniciar');

// ==========================================
// EVENTOS PRINCIPALES
// ==========================================

formulario.addEventListener('submit', (e) => {
  e.preventDefault();
  if (estado.carreraIniciada) return;
  const cedula = entradas.cedula.value.trim();
  const nombre = entradas.nombre.value.trim();
  const municipio = entradas.municipio.value.trim();
  const edad = Number(entradas.edad.value);

  // Validacion estricta
  if (!/^\d+$/.test(cedula)) {
    alert('La cedula solo debe contener digitos enteros.');
    return;
  }
  if (!/^[a-zA-ZñÑaeiouAEIOU\s]+$/.test(nombre) || nombre.length > 16) {
    alert('El nombre solo debe contener letras y tener maximo 16 caracteres.');
    return;
  }
  if (!/^[a-zA-ZñÑaeiouAEIOU\s]+$/.test(municipio)) {
    alert('El municipio solo debe contener letras.');
    return;
  }
  if (Number.isNaN(edad) || edad < 5 || edad > 100 || !Number.isInteger(edad)) {
    alert('La edad debe ser un numero entero entre 5 y 100.');
    return;
  }

  const existe = estado.participantes.some((p) => p.cedula === cedula);
  if (existe) {
    alert('Ya existe un participante con esa cedula.');
    return;
  }

  estado.participantes.push({
    id: Date.now().toString(36) + Math.random().toString(36).substr(2),
    cedula,
    nombre,
    municipio,
    edad,
    asistencia: false,
    estado: 'pendiente',      // 'pendiente', 'corriendo', 'finalizado', 'descalificado'
    distancia: 0,
    segundosTranscurridos: 0,
    horaInicioStr: null,
    horaFinStr: null,
  });
  
  guardarParticipantes();
  formulario.reset();
  renderizarAsistencia();
  renderizarTabla();
});

selectorVelocidad.addEventListener('change', () => {
  estado.factorVelocidad = Number(selectorVelocidad.value);
});

btnIniciar.addEventListener('click', () => {
  if (estado.enEjecucion) return;
  const listos = estado.participantes.filter((p) => p.asistencia);
  if (!listos.length) {
    alert('Debes marcar asistencia de al menos un participante.');
    return;
  }
  const marcaInicio = obtenerMarcaTiempoInicio();
  
  // UX: Mostrar la hora tomada si el usuario no escribio nada
  if (!entradaHora.value.trim()) {
    entradaHora.value = formatearReloj(marcaInicio);
  }

  estado.marcaTiempoInicio = marcaInicio;
  const horaInicioTexto = formatearReloj(marcaInicio);
  
  listos.forEach((p) => {
    p.estado = 'corriendo';
    p.distancia = 0;
    p.segundosTranscurridos = 0;
    p.horaInicioStr = horaInicioTexto;
    p.horaFinStr = null;
  });

  estado.carreraIniciada = true;
  deshabilitarRegistro();
  iniciarTemporizador();
});

btnDetener.addEventListener('click', () => {
  if (!estado.enEjecucion) return;
  detenerTemporizador();
});

btnReanudar.addEventListener('click', () => {
  if (estado.enEjecucion || !estado.carreraIniciada) return;
  iniciarTemporizador();
});

btnReiniciar.addEventListener('click', () => {
  detenerTemporizador();
  estado.participantes.forEach((p) => {
    p.estado = 'pendiente';
    p.distancia = 0;
    p.segundosTranscurridos = 0;
    p.horaInicioStr = null;
    p.horaFinStr = null;
    p.asistencia = false;
  });
  estado.carreraIniciada = false;
  estado.marcaTiempoInicio = null;
  guardarParticipantes(); // Guardar estado limpio
  habilitarRegistro();
  renderizarAsistencia();
  renderizarTabla();
});

// ==========================================
// LOGICA DE SIMULACION Y TIEMPO
// ==========================================

function guardarParticipantes() {
  localStorage.setItem('maraton_datos_v2', JSON.stringify(estado.participantes));
}

function obtenerMarcaTiempoInicio() {
  const valor = entradaHora.value.trim();
  const ahora = new Date();
  if (/^\d{2}:\d{2}:\d{2}$/.test(valor)) {
    const [h, m, s] = valor.split(':').map(Number);
    const marca = new Date();
    marca.setHours(h, m, s, 0);
    return marca;
  }
  return ahora;
}

function iniciarTemporizador() {
  estado.enEjecucion = true;
  estado.ultimoTic = Date.now();
  
  btnIniciar.disabled = true;
  btnDetener.disabled = false;
  btnReanudar.disabled = true;
  
  estado.idTemporizador = setInterval(cicloSimulacion, 1000);
}

function detenerTemporizador() {
  if (estado.idTemporizador) clearInterval(estado.idTemporizador);
  estado.idTemporizador = null;
  estado.enEjecucion = false;
  
  btnDetener.disabled = true;
  btnReanudar.disabled = !todosFinalizados();
}

function cicloSimulacion() {
  const ahora = Date.now();
  const deltaSegundos = (ahora - estado.ultimoTic) / 1000;
  estado.ultimoTic = ahora;
  
  // Ajuste de velocidad (Simulacion vs Tiempo Real)
  const deltaEscalado = deltaSegundos * estado.factorVelocidad;

  estado.participantes.forEach((p) => {
    if (p.estado !== 'corriendo') return;
    
    p.segundosTranscurridos += deltaEscalado;
    
    // Distancia maxima que puede recorrer en este delta de tiempo
    // Velocidad 7 km/h = ~1.94 m/s.
    const pasoMaximo = VELOCIDAD_BASE_MS * deltaEscalado;

    // Logica aleatoria: cada segundo la distancia varia
    // Se aplica una correccion curvada para balancear la probabilidad
    const factorAleatorio = Math.pow(Math.random(), 0.15); 
    const paso = factorAleatorio * pasoMaximo;

    // Regla: "Si la distancia aleatoria es menor a 1 metro, descalificar"
    if (paso < 1) {
      p.estado = 'descalificado';
      const fechaDesq = new Date(estado.marcaTiempoInicio.getTime() + p.segundosTranscurridos * 1000);
      p.horaFinStr = formatearReloj(fechaDesq);
      return;
    }

    p.distancia += paso;

    // Verificar Meta
    if (p.distancia >= META_METROS) {
      p.estado = 'finalizado';
      const segundosFinales = p.segundosTranscurridos;
      const fechaFin = new Date(estado.marcaTiempoInicio.getTime() + segundosFinales * 1000);
      p.horaFinStr = formatearReloj(fechaFin);
      p.distancia = META_METROS;
    }
  });

  if (todosFinalizados()) {
    detenerTemporizador();
    btnReanudar.disabled = true;
  }
  renderizarTabla();
}

function todosFinalizados() {
  const iniciados = estado.participantes.filter((p) => p.estado !== 'pendiente');
  if (!iniciados.length) return false;
  return iniciados.every((p) => p.estado === 'finalizado' || p.estado === 'descalificado');
}

// ==========================================
// RENDERIZADO E INTERFAZ
// ==========================================

function renderizarAsistencia() {
  listaAsistencia.innerHTML = '';
  
  if (estado.participantes.length === 0) {
    listaAsistencia.innerHTML = '<li class="empty-state">No hay participantes registrados.</li>';
    return;
  }

  estado.participantes.forEach((p, index) => {
    const li = document.createElement('li');
    li.className = 'chip';
    
    // Informacion del participante
    const divInfo = document.createElement('div');
    divInfo.className = 'chip__info';
    divInfo.innerHTML = `
      <span class="chip__name">${p.nombre}</span>
      <span class="chip__cedula">${p.cedula}</span>
    `;

    // Acciones (Check y Eliminar)
    const divAcciones = document.createElement('div');
    divAcciones.className = 'chip__actions';

    const btnAsistencia = document.createElement('button');
    btnAsistencia.className = `btn-check ${p.asistencia ? 'checked' : ''}`;
    btnAsistencia.textContent = p.asistencia ? 'Llego ✔' : 'Marcar llegada';
    
    btnAsistencia.addEventListener('click', () => {
      if (estado.carreraIniciada) return;
      p.asistencia = !p.asistencia;
      guardarParticipantes();
      renderizarAsistencia();
    });

    const btnEliminar = document.createElement('button');
    btnEliminar.className = 'btn-delete';
    btnEliminar.innerHTML = '<span aria-hidden="true">&times;</span>'; 
    btnEliminar.title = 'Eliminar participante';
    
    btnEliminar.addEventListener('click', () => {
      if (estado.carreraIniciada) {
        alert('No puedes eliminar participantes una vez iniciada la carrera.');
        return;
      }
      if (confirm(`¿Estas seguro de eliminar a ${p.nombre}?`)) {
        estado.participantes.splice(index, 1);
        guardarParticipantes();
        renderizarAsistencia();
        renderizarTabla();
      }
    });

    divAcciones.appendChild(btnAsistencia);
    divAcciones.appendChild(btnEliminar);

    li.appendChild(divInfo);
    li.appendChild(divAcciones);
    
    listaAsistencia.appendChild(li);
  });
}

function renderizarTabla() {
  // Ordenar tabla: primero finalizados por orden de llegada, luego corriendo, al final descalificados
  const ordenados = [...estado.participantes].sort((a, b) => {
    if (a.estado === 'descalificado' && b.estado !== 'descalificado') return 1;
    if (b.estado === 'descalificado' && a.estado !== 'descalificado') return -1;
    // Si ambos corren o terminaron, mayor distancia primero
    if (a.distancia !== b.distancia) return b.distancia - a.distancia;
    return a.segundosTranscurridos - b.segundosTranscurridos;
  });

  cuerpoTabla.innerHTML = ordenados.map((p) => {
    let textoTiempo = formatearDuracion(p.segundosTranscurridos);
    let claseEstado = 'pending';
    let textoEstadoFila = '';

    if (p.estado === 'descalificado') {
      textoTiempo = 'Descalificado';
      claseEstado = 'disqualified';
      textoEstadoFila = '<span class="status disqualified">Descalificado</span>';
    } else if (p.estado === 'finalizado') {
      claseEstado = 'finished';
      textoEstadoFila = '<span class="status finished">Finalizado</span>';
    } else if (p.estado === 'corriendo') {
      claseEstado = 'running';
      textoEstadoFila = '<span class="status running">Corriendo</span>';
    } else {
      textoEstadoFila = '<span class="status pending">Pendiente</span>';
    }

    const horaFin = (p.estado === 'finalizado' || p.estado === 'descalificado') ? (p.horaFinStr ?? '—') : '—';
    const horaInicio = p.horaInicioStr ?? '—';

    return `<tr>
      <td>${p.nombre}</td>
      <td>${p.cedula}</td>
      <td>${p.municipio}</td>
      <td>${p.edad}</td>
      <td>${horaInicio}</td>
      <td>${horaFin}</td>
      <td>${textoTiempo}</td>
      <td>${p.distancia.toFixed(2)} m</td>
    </tr>`;
  }).join('');
}

function formatearReloj(fecha) {
  const h = String(fecha.getHours()).padStart(2, '0');
  const m = String(fecha.getMinutes()).padStart(2, '0');
  const s = String(fecha.getSeconds()).padStart(2, '0');
  return `${h}:${m}:${s}`;
}

function formatearDuracion(segundos) {
  const total = Math.floor(segundos);
  const h = String(Math.floor(total / 3600)).padStart(2, '0');
  const m = String(Math.floor((total % 3600) / 60)).padStart(2, '0');
  const s = String(total % 60).padStart(2, '0');
  return `${h}:${m}:${s}`;
}

function deshabilitarRegistro() {
  Array.from(formulario.elements).forEach((el) => el.disabled = true);
}

function habilitarRegistro() {
  Array.from(formulario.elements).forEach((el) => el.disabled = false);
  btnIniciar.disabled = false;
  btnDetener.disabled = true;
  btnReanudar.disabled = true;
}

// Inicializacion
renderizarAsistencia();
renderizarTabla();
