alter table public.gasto
  add column factura_emisor varchar(150),
  add column factura_folio varchar(50);

create unique index gasto_factura_unica
  on public.gasto(lower(trim(factura_emisor)), lower(trim(factura_folio)))
  where factura_folio is not null;

create function sgic_private.registrar_factura(p_categoria_id bigint, p_lote_id bigint,
  p_nombre text, p_monto numeric, p_fecha date, p_emisor text, p_folio text)
returns bigint language plpgsql security definer set search_path='' as $$
declare gasto_id bigint;
begin
  perform sgic_private.actor(true);
  if nullif(trim(p_emisor),'') is null or nullif(trim(p_folio),'') is null then
    raise exception 'Completa el proveedor y el folio de la factura';
  end if;
  gasto_id := public.sgic_registrar_gasto(p_categoria_id,p_lote_id,p_nombre,p_monto,p_fecha);
  update public.gasto set factura_emisor=trim(p_emisor), factura_folio=trim(p_folio) where id=gasto_id;
  return gasto_id;
exception when unique_violation then
  raise exception 'Ya existe una factura de este proveedor con ese folio';
end $$;

create function public.sgic_registrar_factura(p_categoria_id bigint, p_lote_id bigint,
  p_nombre text, p_monto numeric, p_fecha date, p_emisor text, p_folio text)
returns bigint language sql security invoker set search_path='' as $$
  select sgic_private.registrar_factura($1,$2,$3,$4,$5,$6,$7)
$$;
revoke all on function sgic_private.registrar_factura(bigint,bigint,text,numeric,date,text,text),
  public.sgic_registrar_factura(bigint,bigint,text,numeric,date,text,text) from public,anon;
grant execute on function sgic_private.registrar_factura(bigint,bigint,text,numeric,date,text,text),
  public.sgic_registrar_factura(bigint,bigint,text,numeric,date,text,text) to authenticated;

create function public.sgic_balance_mensual(p_inicio date, p_meses integer)
returns table(mes date, ventas numeric, animales numeric, insumos numeric, gastos numeric)
language sql stable security invoker set search_path='' as $$
  with meses as (
    select m::date as inicio, (m + interval '1 month')::date as fin
    from generate_series(date_trunc('month',p_inicio::timestamp),
      date_trunc('month',p_inicio::timestamp) + (least(p_meses,12)-1)*interval '1 month',
      interval '1 month') m where p_meses between 1 and 12
  )
  select inicio,
    coalesce((select sum(total_venta) from public.venta where estado='CONFIRMADA' and fecha>=inicio and fecha<fin),0),
    coalesce((select sum(total) from public.compra_animal where fecha>=inicio and fecha<fin),0),
    coalesce((select sum(total) from public.compra_insumo where estado='CONFIRMADA' and fecha>=inicio and fecha<fin),0),
    coalesce((select sum(g.monto) from public.gasto g where g.fecha>=inicio and g.fecha<fin
      and not exists(select 1 from public.uso_insumo u where u.gasto_id=g.id)),0)
  from meses order by inicio
$$;
revoke all on function public.sgic_balance_mensual(date,integer) from public,anon;
grant execute on function public.sgic_balance_mensual(date,integer) to authenticated;
