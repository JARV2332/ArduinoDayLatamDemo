import { useEffect, useMemo, useState } from 'react'
import { jsPDF } from 'jspdf'
import autoTable from 'jspdf-autotable'
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { supabase, supabaseConfigError } from './lib/supabaseClient'

function formatMetric(value, suffix) {
  if (value === null || value === undefined) return '--'
  return `${Number(value).toFixed(1)} ${suffix}`
}

export default function App() {
  const [activeView, setActiveView] = useState('dashboard')
  const [theme, setTheme] = useState('dark')
  const [latest, setLatest] = useState(null)
  const [isLoading, setIsLoading] = useState(true)
  const [realtimeStatus, setRealtimeStatus] = useState('connecting')
  const [allReadings, setAllReadings] = useState([])
  const [selectedSensor, setSelectedSensor] = useState('todos')
  const [reportDevice, setReportDevice] = useState('todos')
  const [isExporting, setIsExporting] = useState(false)
  const [alertThresholds, setAlertThresholds] = useState({ temp: 30, hum: 75 })
  const [isInjecting, setIsInjecting] = useState(false)
  const [injectDevice, setInjectDevice] = useState('simulador-ui-01')

  useEffect(() => {
    document.body.dataset.theme = theme
  }, [theme])

  useEffect(() => {
    if (!supabase) {
      setIsLoading(false)
      setRealtimeStatus('disconnected')
      return () => {}
    }

    let isMounted = true

    const loadInitialData = async () => {
      const { data: latestData, error: latestError } = await supabase
        .from('sensores_data')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle()

      const { data: readingsData, error: readingsError } = await supabase
        .from('sensores_data')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(100)

      if (!isMounted) return

      if (latestError) {
        console.error('Error cargando último registro:', latestError.message)
      } else if (latestData) {
        setLatest(latestData)
      }

      if (readingsError) {
        console.error('Error cargando lecturas:', readingsError.message)
      } else {
        setAllReadings(readingsData || [])
      }

      setIsLoading(false)
    }

    loadInitialData()

    const channel = supabase
      .channel('realtime-sensores-data')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'sensores_data' },
        (payload) => {
          setLatest(payload.new)
          setAllReadings((previous) => [payload.new, ...previous].slice(0, 100))
        },
      )
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') setRealtimeStatus('connected')
        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
          setRealtimeStatus('disconnected')
        }
      })

    return () => {
      isMounted = false
      supabase.removeChannel(channel)
    }
  }, [])

  const statusLabel = useMemo(
    () => (realtimeStatus === 'connected' ? 'Conectado' : 'Desconectado'),
    [realtimeStatus],
  )

  const sensorSummary = useMemo(() => {
    const map = new Map()

    allReadings.forEach((reading) => {
      const device = reading.dispositivo_id || 'sin-id'
      if (!map.has(device)) {
        map.set(device, { device, count: 0, lastSeen: reading.created_at, latestReading: reading })
      }
      const current = map.get(device)
      current.count += 1
      if (new Date(reading.created_at) > new Date(current.lastSeen)) {
        current.lastSeen = reading.created_at
        current.latestReading = reading
      }
    })

    return Array.from(map.values()).sort((a, b) => new Date(b.lastSeen) - new Date(a.lastSeen))
  }, [allReadings])

  const filteredReportRows = useMemo(() => {
    if (reportDevice === 'todos') return allReadings
    return allReadings.filter((row) => row.dispositivo_id === reportDevice)
  }, [allReadings, reportDevice])

  const filteredSensorRows = useMemo(() => {
    if (selectedSensor === 'todos') return allReadings
    return allReadings.filter((row) => row.dispositivo_id === selectedSensor)
  }, [allReadings, selectedSensor])

  const sensorChartData = useMemo(
    () =>
      [...filteredSensorRows]
        .reverse()
        .slice(-30)
        .map((row) => ({
          hora: new Date(row.created_at).toLocaleTimeString('es-MX', {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
          }),
          temperatura: Number(row.temperatura),
          humedad: Number(row.humedad),
        })),
    [filteredSensorRows],
  )

  const reportStats = useMemo(() => {
    if (!filteredReportRows.length) return null

    const totalTemp = filteredReportRows.reduce((acc, row) => acc + Number(row.temperatura || 0), 0)
    const totalHum = filteredReportRows.reduce((acc, row) => acc + Number(row.humedad || 0), 0)

    return {
      total: filteredReportRows.length,
      avgTemp: totalTemp / filteredReportRows.length,
      avgHum: totalHum / filteredReportRows.length,
      maxTemp: Math.max(...filteredReportRows.map((row) => Number(row.temperatura || 0))),
      minTemp: Math.min(...filteredReportRows.map((row) => Number(row.temperatura || 0))),
    }
  }, [filteredReportRows])

  const activeAlerts = useMemo(() => {
    if (!latest) return []
    const alerts = []
    if (Number(latest.temperatura) >= alertThresholds.temp) {
      alerts.push(`Temperatura alta: ${Number(latest.temperatura).toFixed(1)} C`)
    }
    if (Number(latest.humedad) >= alertThresholds.hum) {
      alerts.push(`Humedad alta: ${Number(latest.humedad).toFixed(1)} %`)
    }
    return alerts
  }, [latest, alertThresholds])

  const injectFakeReading = async () => {
    if (!supabase) return
    setIsInjecting(true)
    try {
      const payload = {
        dispositivo_id: injectDevice,
        temperatura: Number((20 + Math.random() * 12).toFixed(2)),
        humedad: Number((35 + Math.random() * 50).toFixed(2)),
      }

      const { error } = await supabase.from('sensores_data').insert(payload)
      if (error) {
        console.error('Error insertando dato fake:', error.message)
      }
    } finally {
      setIsInjecting(false)
    }
  }

  const exportPdfReport = () => {
    if (!filteredReportRows.length) return
    setIsExporting(true)

    try {
      const doc = new jsPDF()
      const now = new Date()
      const title = 'Reporte IoT - Sensores'

      doc.setFontSize(16)
      doc.text(title, 14, 18)
      doc.setFontSize(10)
      doc.text('Proyecto: Arduino Day LATAM', 14, 25)
      doc.text(`Fecha de generacion: ${now.toLocaleString('es-MX')}`, 14, 31)
      doc.text(`Filtro de dispositivo: ${reportDevice}`, 14, 37)

      if (reportStats) {
        doc.text(
          `Resumen: ${reportStats.total} lecturas | Temp promedio ${reportStats.avgTemp.toFixed(2)} C | Hum promedio ${reportStats.avgHum.toFixed(2)} %`,
          14,
          43,
        )
      }

      autoTable(doc, {
        startY: 50,
        head: [['Fecha', 'Dispositivo', 'Temperatura (C)', 'Humedad (%)']],
        body: filteredReportRows.slice(0, 40).map((row) => [
          new Date(row.created_at).toLocaleString('es-MX'),
          row.dispositivo_id,
          Number(row.temperatura).toFixed(2),
          Number(row.humedad).toFixed(2),
        ]),
        styles: { fontSize: 9, cellPadding: 2 },
        headStyles: { fillColor: [15, 23, 42] },
        alternateRowStyles: { fillColor: [241, 245, 249] },
      })

      doc.setFontSize(9)
      doc.text('Desarrollado por Jorge Romero Villanueva | jromerodev28@gmail.com', 14, 281)
      doc.text('Todos los derechos reservados', 14, 286)
      doc.save(`reporte-iot-${now.getTime()}.pdf`)
    } finally {
      setIsExporting(false)
    }
  }

  return (
    <main className="app-shell">
      {supabaseConfigError && (
        <section className="alerts-card">
          <strong>Configuracion incompleta en despliegue</strong>
          <ul>
            <li>{supabaseConfigError}.</li>
            <li>Configura esas variables en Vercel y redeploy.</li>
          </ul>
        </section>
      )}

      <section className="header-card">
        <div>
          <p className="eyebrow">Arduino Day LATAM</p>
          <h1>Dashboard IoT de Grado Industrial</h1>
          <p className="subtle">
            Monitoreo en tiempo real de temperatura y humedad desde ESP8266 + Supabase Realtime.
          </p>
        </div>
        <div className={`status-pill ${realtimeStatus}`}>
          <span className="dot" />
          <span>Realtime: {statusLabel}</span>
        </div>
      </section>

      <div className="toolbar-row">
        <button type="button" className="theme-toggle" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>
          Tema: {theme === 'dark' ? 'Oscuro' : 'Claro'}
        </button>
      </div>

      {!!activeAlerts.length && (
        <section className="alerts-card">
          <strong>Alertas activas</strong>
          <ul>
            {activeAlerts.map((alert) => (
              <li key={alert}>{alert}</li>
            ))}
          </ul>
        </section>
      )}

      <nav className="tabs-nav">
        <button
          type="button"
          className={activeView === 'dashboard' ? 'tab active' : 'tab'}
          onClick={() => setActiveView('dashboard')}
        >
          Dashboard
        </button>
        <button
          type="button"
          className={activeView === 'sensores' ? 'tab active' : 'tab'}
          onClick={() => setActiveView('sensores')}
        >
          Sensores
        </button>
        <button
          type="button"
          className={activeView === 'reportes' ? 'tab active' : 'tab'}
          onClick={() => setActiveView('reportes')}
        >
          Reporteria
        </button>
      </nav>

      {activeView === 'dashboard' && (
        <>
          <section className="metrics-grid">
            <article className="metric-card">
              <p className="metric-title">Ultima Temperatura</p>
              <p className="metric-value">{formatMetric(latest?.temperatura, 'C')}</p>
            </article>
            <article className="metric-card">
              <p className="metric-title">Ultima Humedad</p>
              <p className="metric-value">{formatMetric(latest?.humedad, '%')}</p>
            </article>
          </section>

          <section className="table-card">
            <h2>Panel de pruebas</h2>
            <p className="subtle">Inyecta datos fake desde la UI para probar Realtime sin hardware.</p>
            <div className="report-controls">
              <label htmlFor="injectDevice">Dispositivo de prueba:</label>
              <input
                id="injectDevice"
                value={injectDevice}
                onChange={(event) => setInjectDevice(event.target.value)}
                placeholder="simulador-ui-01"
              />
              <button type="button" onClick={injectFakeReading} disabled={isInjecting || !injectDevice.trim()}>
                {isInjecting ? 'Enviando...' : 'Inyectar dato fake'}
              </button>
            </div>

            <div className="report-controls">
              <label htmlFor="tempThreshold">Umbral temperatura (C):</label>
              <input
                id="tempThreshold"
                type="number"
                value={alertThresholds.temp}
                onChange={(event) =>
                  setAlertThresholds((current) => ({ ...current, temp: Number(event.target.value || 0) }))
                }
              />
              <label htmlFor="humThreshold">Umbral humedad (%):</label>
              <input
                id="humThreshold"
                type="number"
                value={alertThresholds.hum}
                onChange={(event) =>
                  setAlertThresholds((current) => ({ ...current, hum: Number(event.target.value || 0) }))
                }
              />
            </div>
          </section>
        </>
      )}

      {activeView === 'sensores' && (
        <section className="table-card">
          <h2>Sensores detectados</h2>
          <p className="subtle">Selecciona un sensor para ver historial y graficas de su telemetria.</p>
          <div className="report-controls">
            <label htmlFor="sensorFilter">Sensor:</label>
            <select
              id="sensorFilter"
              value={selectedSensor}
              onChange={(event) => setSelectedSensor(event.target.value)}
            >
              <option value="todos">todos</option>
              {sensorSummary.map((sensor) => (
                <option key={sensor.device} value={sensor.device}>
                  {sensor.device}
                </option>
              ))}
            </select>
            <span className="subtle">Historial visible: {filteredSensorRows.length} lecturas</span>
          </div>

          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Dispositivo</th>
                  <th>Ultima Temperatura</th>
                  <th>Ultima Humedad</th>
                  <th>Lecturas</th>
                  <th>Ultima vez visto</th>
                </tr>
              </thead>
              <tbody>
                {sensorSummary.length ? (
                  sensorSummary.map((sensor) => (
                    <tr key={sensor.device}>
                      <td>{sensor.device}</td>
                      <td>{formatMetric(sensor.latestReading?.temperatura, 'C')}</td>
                      <td>{formatMetric(sensor.latestReading?.humedad, '%')}</td>
                      <td>{sensor.count}</td>
                      <td>{new Date(sensor.lastSeen).toLocaleString('es-MX')}</td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan="5">Aun no hay sensores con registros.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="sensor-history-grid">
            <article className="table-card inner-card">
              <h3>Grafica de tendencia</h3>
              <p className="subtle">Ultimas 30 lecturas del sensor seleccionado.</p>
              <div className="chart-wrap">
                {sensorChartData.length ? (
                  <ResponsiveContainer width="100%" height={290}>
                    <LineChart data={sensorChartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#64748b44" />
                      <XAxis dataKey="hora" />
                      <YAxis />
                      <Tooltip />
                      <Legend />
                      <Line type="monotone" dataKey="temperatura" stroke="#f97316" strokeWidth={2} dot={false} />
                      <Line type="monotone" dataKey="humedad" stroke="#38bdf8" strokeWidth={2} dot={false} />
                    </LineChart>
                  </ResponsiveContainer>
                ) : (
                  <p className="subtle">No hay datos para graficar.</p>
                )}
              </div>
            </article>

            <article className="table-card inner-card">
              <h3>Historial de lecturas</h3>
              <p className="subtle">Eventos recientes para el sensor seleccionado.</p>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Fecha</th>
                      <th>Sensor</th>
                      <th>Temperatura</th>
                      <th>Humedad</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredSensorRows.slice(0, 20).map((row) => (
                      <tr key={`hist-${row.id}`}>
                        <td>{new Date(row.created_at).toLocaleString('es-MX')}</td>
                        <td>{row.dispositivo_id}</td>
                        <td>{Number(row.temperatura).toFixed(1)} C</td>
                        <td>{Number(row.humedad).toFixed(1)} %</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </article>
          </div>
        </section>
      )}

      {activeView === 'reportes' && (
        <section className="table-card report-card">
          <h2>Reporteria</h2>
          <p className="subtle">Resumen ejecutivo + exportacion PDF para compartir resultados.</p>

          <div className="report-controls">
            <label htmlFor="deviceFilter">Dispositivo:</label>
            <select
              id="deviceFilter"
              value={reportDevice}
              onChange={(event) => setReportDevice(event.target.value)}
            >
              <option value="todos">todos</option>
              {sensorSummary.map((sensor) => (
                <option key={sensor.device} value={sensor.device}>
                  {sensor.device}
                </option>
              ))}
            </select>

            <button type="button" onClick={exportPdfReport} disabled={!filteredReportRows.length || isExporting}>
              {isExporting ? 'Generando PDF...' : 'Exportar PDF'}
            </button>
          </div>

          <div className="mini-metrics report-summary">
            <article className="metric-card compact">
              <p className="metric-title">Total lecturas</p>
              <p className="metric-value">{reportStats?.total ?? 0}</p>
            </article>
            <article className="metric-card compact">
              <p className="metric-title">Temp Promedio</p>
              <p className="metric-value">{reportStats ? `${reportStats.avgTemp.toFixed(1)} C` : '--'}</p>
            </article>
            <article className="metric-card compact">
              <p className="metric-title">Hum Promedio</p>
              <p className="metric-value">{reportStats ? `${reportStats.avgHum.toFixed(1)} %` : '--'}</p>
            </article>
            <article className="metric-card compact">
              <p className="metric-title">Temp Maxima</p>
              <p className="metric-value">{reportStats ? `${reportStats.maxTemp.toFixed(1)} C` : '--'}</p>
            </article>
            <article className="metric-card compact">
              <p className="metric-title">Temp Minima</p>
              <p className="metric-value">{reportStats ? `${reportStats.minTemp.toFixed(1)} C` : '--'}</p>
            </article>
          </div>

          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Fecha</th>
                  <th>Dispositivo</th>
                  <th>Temperatura</th>
                  <th>Humedad</th>
                  <th>Estado</th>
                </tr>
              </thead>
              <tbody>
                {filteredReportRows.slice(0, 15).map((row) => {
                  const isRisk =
                    Number(row.temperatura) >= alertThresholds.temp || Number(row.humedad) >= alertThresholds.hum
                  return (
                    <tr key={row.id}>
                      <td>{new Date(row.created_at).toLocaleString('es-MX')}</td>
                      <td>{row.dispositivo_id}</td>
                      <td>{Number(row.temperatura).toFixed(1)} C</td>
                      <td>{Number(row.humedad).toFixed(1)} %</td>
                      <td>{isRisk ? 'Atencion' : 'Normal'}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <section className="footer-info">
        {isLoading ? (
          <p>Cargando datos iniciales...</p>
        ) : latest ? (
          <p>
            Ultima actualizacion del dispositivo <strong>{latest.dispositivo_id}</strong> en{' '}
            <strong>{new Date(latest.created_at).toLocaleString('es-MX')}</strong>
          </p>
        ) : (
          <p>Aun no hay registros en `sensores_data`.</p>
        )}
      </section>

      <footer className="legal-footer">
        <p>Desarrollado por Jorge Romero Villanueva</p>
        <p>Contacto: jromerodev28@gmail.com</p>
        <p>Todos los derechos reservados {new Date().getFullYear()}</p>
      </footer>
    </main>
  )
}
