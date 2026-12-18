// Entrada exclusiva del sitio alojado. El acceso inicial solo consulta la sesión.
const root = document.getElementById('ops-root')
let metadata = {}
let timer

async function start() {
  const { api } = await import('./ui.js')
  const session = await api('session')
  if (!session.authorized) return { session }
  const [operations, legal, meta, catalog] = await Promise.all([
    import('./ops.js'), import('./legal-ui.js'), api('meta'), api('content')
  ])
  if (!meta.hosted || !meta.authorized || !Array.isArray(catalog.products)) throw Error('Sesión no disponible')
  return { session, operations, legal, meta, catalog }
}

try {
  const timeout = new Promise((_,reject) => {
    timer = setTimeout(() => reject(Error('Tiempo agotado')),4900)
  })
  const { session, operations, legal, meta, catalog } = await Promise.race([start(),timeout])
  clearTimeout(timer)
  if (!session.authorized) {
    root.innerHTML = session.signedIn
      ? '<div class="ops-surface"><p>Esta cuenta no tiene acceso al panel. Usa la cuenta propietaria de Auto Artes.</p><a class="button button-outline" target="_top" href="/signout-with-chatgpt?return_to=%2Fpanel.html">Cambiar de cuenta</a></div>'
      : '<div class="ops-surface"><p>Accede con la cuenta propietaria de Auto Artes.</p><a class="button button-gold" target="_top" href="/signin-with-chatgpt?return_to=%2Fpanel.html">Iniciar sesión con ChatGPT</a></div>'
    root.setAttribute('aria-busy','false')
  } else {
    metadata = meta
    legal.setupLegal(() => metadata)
    await operations.setupOperations({ catalog, meta, initialSession:session, onMeta:value => { metadata = value } })
  }
} catch {
  root.innerHTML = '<div class="ops-surface"><p role="alert">No se pudo cargar el panel. Comprueba la conexión y vuelve a intentarlo.</p><a class="button button-outline" href="panel.html">Reintentar</a></div>'
  root.setAttribute('aria-busy','false')
} finally {
  clearTimeout(timer)
}
