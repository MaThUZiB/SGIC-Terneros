import { useEffect, useState } from 'react'
import { supabase } from '../api/supabase'
import { hoy, moneda } from '../utils/format'

type Month = { mes: string; ventas: number; animales: number; insumos: number; gastos: number }
type Period = 'mes' | 'anual' | 'movil'
const amountSpent = (m: Month) => Number(m.animales) + Number(m.insumos) + Number(m.gastos)
const monthName = new Intl.DateTimeFormat('es-CL', { month: 'short', year: 'numeric' })

export function MonthlyBalance({revision}: {revision: number}) {
  const [period, setPeriod] = useState<Period>('movil')
  const [month, setMonth] = useState(hoy().slice(0, 7))
  const [rows, setRows] = useState<Month[] | null>(null)
  const [error, setError] = useState('')
  const [year, setYear] = useState(hoy().slice(0,4))
  const selected = period === 'anual' ? year + '-01' : month
  const end = new Date(selected + '-01T12:00:00')
  if (period === 'anual') end.setMonth(0)
  if (period === 'movil') end.setMonth(end.getMonth() - 11)
  const start = /^\d{4}-\d{2}$/.test(selected) && Number.isFinite(end.getTime()) ?
    end.getFullYear() + '-' + String(end.getMonth()+1).padStart(2,'0') + '-01' : ''
  const count = period === 'mes' ? 1 : 12
  useEffect(() => {
    let active = true
    setRows(null)
    setError('')
    async function load() {
      if (!start) return
      try {
        if (!supabase) throw Error()
        const result = await supabase.rpc('sgic_balance_mensual', {p_inicio:start, p_meses:count})
        if (result.error) throw result.error
        if (active) setRows(result.data as Month[])
      } catch {
        if (active) setError('No se pudo cargar el balance del período.')
      }
    }
    void load()
    return () => { active = false }
  }, [start, count, revision])
  const sales = rows?.reduce((s,m) => s + Number(m.ventas), 0) ?? 0
  const expenses = rows?.reduce((s,m) => s + amountSpent(m), 0) ?? 0
  return <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
    <h2 className="font-semibold">Ventas, compras y gastos del predio</h2>
    <div className="flex flex-wrap items-center gap-3 text-sm">
      <select aria-label="Período del balance" className="rounded-lg border p-2" value={period} onChange={e=>setPeriod(e.target.value as Period)}>
        <option value="mes">Mes</option><option value="anual">Año calendario</option><option value="movil">Últimos 12 meses</option>
      </select>
      <label>{period==='anual'?'Año':period==='movil'?'Mes de cierre':'Mes'} {period==='anual'
        ? <input type="number" min="1900" max="9999" className="w-24 rounded-lg border p-2" value={year} onChange={e=>setYear(e.target.value)}/>
        : <input type="month" className="rounded-lg border p-2" value={month} onChange={e=>setMonth(e.target.value)}/>}</label>
    </div>
    <p className="text-xs text-slate-600">Importes por fecha de operación. Cada compra se cuenta una vez. Para ver cuánto ha consumido cada lote y su resultado al vender, abre Rentabilidad.</p>
    {error ? <p role="alert">{error}</p> : !start ? <p>Selecciona un período.</p> : !rows ? <p>Cargando balance…</p> : <>
      <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
        <span>Ventas <strong>{moneda(sales)}</strong></span>
        <span>Compras y gastos <strong>{moneda(expenses)}</strong></span>
        <span>Ventas menos compras y gastos <strong>{moneda(sales-expenses)}</strong></span>
      </div>
      <div className="overflow-x-auto"><table className="w-full whitespace-nowrap text-right text-sm">
        <thead><tr>{['Mes','Ventas','Compra de animales','Insumos','Otros gastos','Diferencia'].map(h=><th className="p-2 first:text-left" key={h}>{h}</th>)}</tr></thead>
        <tbody>{rows.map(m=><tr key={m.mes} className="border-t border-slate-100">
          <th className="p-2 text-left font-normal">{monthName.format(new Date(m.mes+'T12:00:00'))}</th>
          {[m.ventas,m.animales,m.insumos,m.gastos,Number(m.ventas)-amountSpent(m)].map((n,i)=><td key={i} className="p-2 tabular-nums">{moneda(n)}</td>)}
        </tr>)}</tbody>
      </table></div>
    </>}
  </section>
}
