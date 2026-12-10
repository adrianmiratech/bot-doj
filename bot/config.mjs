// Configuración compartida del bot DOJ | Siega Community.
import fs from 'fs';

const ENV_PATH = process.env.DOJ_ENV || 'C:/Users/Usuario/Desktop/datos.env';
export const env = Object.fromEntries(
  fs.readFileSync(ENV_PATH, 'utf8').split(/\r?\n/)
    .filter(l => l.includes('=') && !l.trim().startsWith('#'))
    .map(l => { const i = l.indexOf('='); return [l.slice(0, i).trim(), l.slice(i + 1).trim().replace(/^["']|["']$/g, '')]; })
);

// Conexión con el panel web doj-web (api/bot.php)
const leerEnv = ruta => fs.existsSync(ruta) ? Object.fromEntries(fs.readFileSync(ruta, 'utf8').split(/\r?\n/)
  .filter(l => l.includes('=') && !l.trim().startsWith('#'))
  .map(l => { const i = l.indexOf('='); return [l.slice(0, i).trim(), l.slice(i + 1).trim()]; })) : {};
export const WEB = leerEnv(new URL('./web.env', import.meta.url));

// IDs de roles y canales generados por setup.mjs
const ids = JSON.parse(fs.readFileSync(new URL('../ids.json', import.meta.url), 'utf8'));
export const ROL = ids.roles;
export const CANAL = ids.channels;
export const FIRMA = 'Departamento de Justicia · DOJ | Siega Community';

/**
 * Departamentos para /contratar.
 *  cargos:   de mayor a menor rango
 *  roles:    roles de departamento que se dan junto al cargo
 *  jefes:    cargos que pueden contratar en ese departamento (por debajo de su rango)
 *  staff:    si recibe además "Personal DOJ"
 *  soloAdmin: solo Administración DOJ puede contratar aquí
 *  oposiciones: aparece en el formulario de oposiciones de Discord (el SAPD lleva las suyas)
 */
export const DEPARTAMENTOS = {
  direccion: {
    nombre: 'Dirección', emoji: '👑', soloAdmin: true,
    cargos: ['Fiscal General', 'Fiscal General Adjunto'],
    roles: ['Dirección DOJ'], jefes: [], staff: true,
  },
  judicatura: {
    nombre: 'Judicatura', emoji: '👨‍⚖️',
    cargos: ['Juez Presidente del Tribunal Supremo', 'Juez del Tribunal Supremo', 'Juez del Tribunal Superior', 'Juez de Primera Instancia', 'Juez en Prácticas'],
    roles: ['Judicatura'], jefes: ['Juez Presidente del Tribunal Supremo'], staff: true, oposiciones: true,
  },
  fiscalia: {
    nombre: 'Fiscalía', emoji: '📁',
    cargos: ['Fiscal de Distrito', 'Fiscal de Distrito Adjunto', 'Fiscal Jefe', 'Fiscal', 'Fiscal en Prácticas'],
    roles: ['Fiscalía'], jefes: ['Fiscal de Distrito'], staff: true, oposiciones: true,
  },
  abogacia: {
    nombre: 'Abogacía', emoji: '⚖️',
    cargos: ['Abogado Jefe', 'Abogado de Oficio', 'Abogado Privado', 'Abogado en Prácticas'],
    roles: ['Abogacía', 'Colegio de Abogados'], jefes: ['Abogado Jefe'], staff: true, oposiciones: true,
    // El abogado privado no es personal del DOJ: solo entra al Colegio de Abogados
    excepciones: { 'Abogado Privado': { roles: ['Colegio de Abogados'], staff: false } },
  },
  sapd: {
    nombre: 'SAPD', emoji: '🎖️',
    cargos: ['Jefe SAPD', 'Subjefe SAPD', 'Agente SAPD', 'Agente de Sala SAPD'],
    roles: ['SAPD'], jefes: ['Jefe SAPD'], staff: true,
  },
  secretaria: {
    nombre: 'Secretaría Judicial', emoji: '📜',
    cargos: ['Secretario Judicial Jefe', 'Secretario Judicial', 'Notario'],
    roles: ['Secretaría Judicial'], jefes: ['Secretario Judicial Jefe'], staff: true, oposiciones: true,
  },
  asuntos_internos: {
    nombre: 'Asuntos Internos', emoji: '🔒',
    cargos: ['Inspector de Asuntos Internos'],
    roles: ['Asuntos Internos DOJ'], jefes: [], staff: true,
  },
};

// Cargos que no reciben acceso al panel web (no son personal del DOJ)
export const SIN_PANEL = ['Abogado Privado'];

// Roles que se retiran al ser contratado
export const ROLES_A_QUITAR = ['Aspirante DOJ'];
