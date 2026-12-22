import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { api, extraerError } from '../api/client'
import { Boton, Card, Campo, inputCls, MensajeError, Modal, PageHeader, Spinner, Tabla, type Columna } from './ui'

export interface Opcion {
  value: number | string
  label: string
}

export interface CampoDef {
  name: string
  label: string
  type?: 'text' | 'number' | 'date' | 'textarea' | 'select' | 'checkbox' | 'email'
  required?: boolean
  step?: string
  placeholder?: string
  opciones?: Opcion[]
  opcionesEndpoint?: string
  endpointFiltro?: { campo: string; param: string }
  opcionesLabelField?: string
  defaultValue?: unknown
  ayuda?: string
  ocultoEnEdicion?: boolean
  creacionRapida?: CreacionRapidaDef
}

export interface CreacionRapidaDef {
  endpoint: string
  titulo: string
  etiquetaBoton: string
  campos: CampoDef[]
}

export interface FiltroDef {
  label: string
  param: string
  opciones: Opcion[]
}

interface CrudPageProps {
  titulo: string
  description?: string
  endpoint: string
  columnas: Columna<any>[]
  campos: CampoDef[]
  puedeCrear?: boolean
  puedeEditar?: boolean
  puedeEliminar?: boolean
  filtros?: FiltroDef[]
  accionesExtra?: (row: any, recargar: () => void) => ReactNode
  onRowClick?: (row: any) => void
  etiquetaCrear?: string
}

type Valores = Record<string, unknown>

function valoresIniciales(campos: CampoDef[]): Valores {
  const v: Valores = {}
  for (const c of campos) {
    if (c.defaultValue !== undefined) v[c.name] = c.defaultValue
    else if (c.type === 'checkbox') v[c.name] = true
    else v[c.name] = ''
  }
  return v
}

export function CrudPage({
  titulo,
  description,
  endpoint,
  columnas,
  campos,
  puedeCrear = true,
  puedeEditar = true,
  puedeEliminar = true,
  filtros = [],
  accionesExtra,
  onRowClick,
  etiquetaCrear = 'Nuevo',
}: CrudPageProps) {
  const [datos, setDatos] = useState<any[]>([])
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState('')
  const [pagina, setPagina] = useState(1)
  const [haySiguiente, setHaySiguiente] = useState(false)
  const [filtrosActivos, setFiltrosActivos] = useState<Record<string, string>>({})

  const [modalAbierto, setModalAbierto] = useState(false)
  const [editando, setEditando] = useState<any | null>(null)
  const [valores, setValores] = useState<Valores>({})
  const [guardando, setGuardando] = useState(false)
  const [errorForm, setErrorForm] = useState('')
  const [opcionesDinamicas, setOpcionesDinamicas] = useState<Record<string, Opcion[]>>({})
  const [campoCreacion, setCampoCreacion] = useState<CampoDef | null>(null)
  const [valoresCreacion, setValoresCreacion] = useState<Valores>({})
  const [guardandoCreacion, setGuardandoCreacion] = useState(false)
  const [errorCreacion, setErrorCreacion] = useState('')

  const cargar = useCallback(async () => {
    setCargando(true)
    setError('')
    try {
      const params: Record<string, string | number> = { page: pagina }
      for (const [k, v] of Object.entries(filtrosActivos)) {
        if (v) params[k] = v
      }
      const { data } = await api.get(endpoint, { params })
      if (Array.isArray(data)) {
        setDatos(data)
        setHaySiguiente(false)
      } else {
        setDatos(data.results ?? [])
        setHaySiguiente(Boolean(data.next))
      }
    } catch (e) {
      setError(extraerError(e))
    } finally {
      setCargando(false)
    }
  }, [endpoint, pagina, filtrosActivos])

  useEffect(() => {
    void cargar()
  }, [cargar])

  const opcionesPorCampo = useMemo(() => {
    const mapa: Record<string, Opcion[]> = {}
    for (const c of campos) {
      if (c.opciones) mapa[c.name] = c.opciones
      if (opcionesDinamicas[c.name]) mapa[c.name] = opcionesDinamicas[c.name]
    }
    return mapa
  }, [campos, opcionesDinamicas])

  useEffect(() => {
    const conEndpoint = campos.filter((c) => c.opcionesEndpoint && !c.opciones)
    if (conEndpoint.length === 0) return
    let activo = true
    void (async () => {
      const resultado: Record<string, Opcion[]> = {}
      await Promise.all(
        conEndpoint.map(async (c) => {
          try {
            const { data } = await api.get(c.opcionesEndpoint as string)
            const lista = Array.isArray(data) ? data : (data.results ?? [])
            const labelField = c.opcionesLabelField ?? 'nombre'
            resultado[c.name] = lista.map((item: Record<string, unknown>) => ({
              value: item.id as number,
              label: String(item[labelField] ?? item.id),
            }))
          } catch {
            resultado[c.name] = []
          }
        }),
      )
      if (activo) setOpcionesDinamicas((prev) => ({ ...prev, ...resultado }))
    })()
    return () => {
      activo = false
    }
  }, [campos])

  async function cargarOpcionesCampo(c: CampoDef) {
    if (!c.opcionesEndpoint) return
    try {
      const { data } = await api.get(c.opcionesEndpoint)
      const lista = Array.isArray(data) ? data : (data.results ?? [])
      const labelField = c.opcionesLabelField ?? 'nombre'
      const opciones = lista.map((item: Record<string, unknown>) => ({
        value: item.id as number,
        label: String(item[labelField] ?? item.id),
      }))
      setOpcionesDinamicas((prev) => ({ ...prev, [c.name]: opciones }))
    } catch {
      setOpcionesDinamicas((prev) => ({ ...prev, [c.name]: [] }))
    }
  }

  function abrirCreacionRapida(c: CampoDef) {
    if (!c.creacionRapida) return
    setCampoCreacion(c)
    setValoresCreacion(valoresIniciales(c.creacionRapida.campos))
    setErrorCreacion('')
  }

  async function guardarCreacionRapida() {
    if (!campoCreacion?.creacionRapida) return
    const definicion = campoCreacion.creacionRapida
    setGuardandoCreacion(true)
    setErrorCreacion('')
    try {
      const payload = limpiarVacios(valoresCreacion)
      const { data } = await api.post(definicion.endpoint, payload)
      await cargarOpcionesCampo(campoCreacion)
      setValores((prev) => ({ ...prev, [campoCreacion.name]: String(data.id) }))
      setCampoCreacion(null)
    } catch (e) {
      setErrorCreacion(extraerError(e))
    } finally {
      setGuardandoCreacion(false)
    }
  }

  function abrirCrear() {
    setEditando(null)
    setValores(valoresIniciales(campos))
    setErrorForm('')
    setModalAbierto(true)
  }

  function abrirEditar(row: any) {
    const v: Valores = {}
    for (const c of campos) {
      const valor = (row as Record<string, unknown>)[c.name]
      v[c.name] = valor ?? (c.type === 'checkbox' ? false : '')
    }
    setEditando(row)
    setValores(v)
    setErrorForm('')
    setModalAbierto(true)
  }

  function limpiarVacios(v: Valores): Valores {
    const salida: Valores = {}
    for (const [k, valor] of Object.entries(v)) {
      if (valor === '') salida[k] = null
      else salida[k] = valor
    }
    return salida
  }

  async function guardar() {
    setGuardando(true)
    setErrorForm('')
    try {
      const payload = limpiarVacios(valores)
      if (editando) {
        await api.patch(`${endpoint}${editando.id}/`, payload)
      } else {
        await api.post(endpoint, payload)
      }
      setModalAbierto(false)
      await cargar()
    } catch (e) {
      setErrorForm(extraerError(e))
    } finally {
      setGuardando(false)
    }
  }

  async function eliminar(row: any) {
    if (!window.confirm(`¿Eliminar el registro #${row.id}?`)) return
    try {
      await api.delete(`${endpoint}${row.id}/`)
      await cargar()
    } catch (e) {
      setError(extraerError(e))
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        titulo={titulo}
        descripcion={description}
        acciones={
          <>
            {filtros.map((f) => (
              <div key={f.param} className="flex flex-col text-xs text-slate-500">
                <span className="font-medium">{f.label}</span>
                <select
                  className="mt-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 shadow-sm focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                  value={filtrosActivos[f.param] ?? ''}
                  onChange={(e) => {
                    setPagina(1)
                    setFiltrosActivos((prev) => ({ ...prev, [f.param]: e.target.value }))
                  }}
                >
                  <option value="">Todos</option>
                  {f.opciones.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </div>
            ))}
            {puedeCrear && <Boton onClick={abrirCrear}>+ {etiquetaCrear}</Boton>}
          </>
        }
      />

      {error && <MensajeError mensaje={error} />}

      <Card>
        {cargando ? (
          <Spinner />
        ) : (
          <>
            <Tabla
              columnas={columnas}
              datos={datos}
              acciones={
                puedeEditar || puedeEliminar || accionesExtra
                  ? (row) => (
                      <div className="flex justify-end gap-2">
                        {accionesExtra?.(row, cargar)}
                        {puedeEditar && (
                          <Boton variante="secundario" onClick={() => abrirEditar(row)}>
                            Editar
                          </Boton>
                        )}
                        {puedeEliminar && (
                          <Boton variante="peligro" onClick={() => void eliminar(row)}>
                            Eliminar
                          </Boton>
                        )}
                      </div>
                    )
                  : undefined
              }
              onRowClick={onRowClick}
            />
            {(pagina > 1 || haySiguiente) && (
              <div className="mt-4 flex items-center justify-between text-sm text-slate-500">
                <Boton variante="secundario" disabled={pagina <= 1} onClick={() => setPagina((p) => p - 1)}>
                  Anterior
                </Boton>
                <span>Página {pagina}</span>
                <Boton variante="secundario" disabled={!haySiguiente} onClick={() => setPagina((p) => p + 1)}>
                  Siguiente
                </Boton>
              </div>
            )}
          </>
        )}
      </Card>

      <Modal
        abierto={modalAbierto}
        titulo={editando ? `Editar ${titulo}` : `Nuevo ${titulo}`}
        onClose={() => setModalAbierto(false)}
      >
        <div className="space-y-4">
          {errorForm && <MensajeError mensaje={errorForm} />}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {campos
              .filter((c) => !(editando && c.ocultoEnEdicion))
              .map((c) => (
                <Campo
                  key={c.name}
                  label={c.label}
                  requerido={c.required}
                  ayuda={c.ayuda}
                  className={c.type === 'textarea' ? 'sm:col-span-2' : ''}
                >
                  <div className={c.creacionRapida ? 'flex items-start gap-2' : ''}>
                    <div className={c.creacionRapida ? 'min-w-0 flex-1' : ''}>
                      <CampoInput
                        campo={c}
                        valor={valores[c.name]}
                        opciones={opcionesPorCampo[c.name] ?? c.opciones ?? []}
                        onChange={(v) => setValores((prev) => ({ ...prev, [c.name]: v }))}
                      />
                    </div>
                    {c.creacionRapida && (
                      <Boton
                        variante="secundario"
                        className="mt-0 shrink-0 whitespace-nowrap"
                        onClick={() => abrirCreacionRapida(c)}
                      >
                        {c.creacionRapida.etiquetaBoton}
                      </Boton>
                    )}
                  </div>
                </Campo>
              ))}
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Boton variante="secundario" onClick={() => setModalAbierto(false)}>
              Cancelar
            </Boton>
            <Boton onClick={() => void guardar()} disabled={guardando}>
              {guardando ? 'Guardando...' : 'Guardar'}
            </Boton>
          </div>
        </div>
      </Modal>

      {campoCreacion?.creacionRapida && (
        <Modal
          abierto
          titulo={campoCreacion.creacionRapida.titulo}
          onClose={() => setCampoCreacion(null)}
          ancho="max-w-lg"
        >
          <div className="space-y-4">
            {errorCreacion && <MensajeError mensaje={errorCreacion} />}
            <div className="grid grid-cols-1 gap-4">
              {campoCreacion.creacionRapida.campos.map((c) => (
                <Campo
                  key={c.name}
                  label={c.label}
                  requerido={c.required}
                  ayuda={c.ayuda}
                >
                  <CampoInput
                    campo={c}
                    valor={valoresCreacion[c.name]}
                    opciones={c.opciones ? c.opciones : []}
                    onChange={(v) => setValoresCreacion((prev) => ({ ...prev, [c.name]: v }))}
                  />
                </Campo>
              ))}
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Boton variante="secundario" onClick={() => setCampoCreacion(null)}>
                Cancelar
              </Boton>
              <Boton onClick={() => void guardarCreacionRapida()} disabled={guardandoCreacion}>
                {guardandoCreacion ? 'Guardando...' : 'Guardar categoría'}
              </Boton>
            </div>
          </div>
        </Modal>
      )}
    </div>
  )
}

function CampoInput({
  campo,
  valor,
  opciones,
  onChange,
}: {
  campo: CampoDef
  valor: unknown
  opciones: Opcion[]
  onChange: (v: unknown) => void
}) {
  const base = inputCls
  if (campo.type === 'select') {
    return (
      <select
        className={`${base} appearance-none pr-8 bg-no-repeat bg-[right_0.5rem_center] bg-[length:1.1em_1.1em] bg-[url("data:image/svg+xml;charset=utf-8,%3Csvg xmlns='http://www.w3.org/2000/svg' fill='none' viewBox='0 0 24 24' stroke='%2364748b' stroke-width='2'%3E%3Cpath stroke-linecap='round' stroke-linejoin='round' d='M19 9l-7 7-7-7'/%3E%3C/svg%3E")]`}
        value={String(valor ?? '')}
        onChange={(e) => onChange(e.target.value)}
      >
        <option value="">— Seleccionar —</option>
        {opciones.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    )
  }
  if (campo.type === 'checkbox') {
    return (
      <input
        type="checkbox"
        className="mt-2 h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
        checked={Boolean(valor)}
        onChange={(e) => onChange(e.target.checked)}
      />
    )
  }
  if (campo.type === 'textarea') {
    return (
      <textarea
        className={base}
        rows={3}
        value={String(valor ?? '')}
        placeholder={campo.placeholder}
        onChange={(e) => onChange(e.target.value)}
      />
    )
  }
  return (
    <input
      className={base}
      type={campo.type ?? 'text'}
      step={campo.step}
      value={String(valor ?? '')}
      placeholder={campo.placeholder}
      onChange={(e) => onChange(e.target.value)}
    />
  )
}