import { useState, useMemo, useRef } from 'react';
import { useStore } from '../store/useStore';
import { Filter, Download, Home, DollarSign } from 'lucide-react';
import html2pdf from 'html2pdf.js';
import { parseSafeDate, formatSafeDate } from '../utils/dateUtils';
import { MONTH_FILTER_OPTIONS } from '../config/constants';
import './Reports.css';

const Reports = () => {
  const { reservations, cabins } = useStore();

  const [filterType, setFilterType] = useState('all'); // 'all', 'owner', 'cabin'
  const [selectedFilter, setSelectedFilter] = useState('all');
  const [selectedMonth, setSelectedMonth] = useState(new Date().getMonth().toString());
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear().toString());

  const reportRef = useRef(null);

  const getCabinOwner = (cabin) => {
    if (!cabin) return 'Dueño 1';
    if (cabin.owner && cabin.owner.trim() !== '') {
      return cabin.owner.trim();
    }
    const cId = String(cabin.id);
    if (cId === '1' || cId === '2' || cabin.name?.toLowerCase().includes('grande') || cabin.name?.toLowerCase().includes('pequeña')) {
      return 'Dueño 1';
    }
    if (cId === '3' || cId === '4' || cabin.name?.toLowerCase().includes('mediana')) {
      return 'Dueño 2';
    }
    return 'Dueño 1';
  };

  const owners = useMemo(() => {
    const list = Array.from(new Set(cabins.map((c) => getCabinOwner(c))));
    return list.length > 0 ? list : ['Dueño 1', 'Dueño 2'];
  }, [cabins]);

  const filteredReservations = useMemo(() => {
    let results = reservations.filter((res) => {
      if ((res.status && res.status !== 'confirmed') || res.isBlock || !res.startDate) {
        return false;
      }
      const d = parseSafeDate(res.startDate);
      if (d.getFullYear().toString() !== String(selectedYear)) return false;
      if (selectedMonth !== 'all' && d.getMonth().toString() !== selectedMonth) return false;
      return true;
    });

    if (filterType === 'cabin' && selectedFilter !== 'all') {
      results = results.filter((res) => String(res.cabinId) === String(selectedFilter));
    } else if (filterType === 'owner' && selectedFilter !== 'all') {
      results = results.filter((res) => {
        const cabin = cabins.find((c) => String(c.id) === String(res.cabinId));
        return getCabinOwner(cabin) === selectedFilter;
      });
    }

    return [...results].sort((a, b) => {
      const dA = parseSafeDate(a.startDate).getTime();
      const dB = parseSafeDate(b.startDate).getTime();
      return dA - dB;
    });
  }, [reservations, cabins, selectedMonth, selectedYear, filterType, selectedFilter]);

  const totalIncome = filteredReservations.reduce((acc, res) => acc + Number(res.totalCost || 0), 0);

  const handleExportPDF = () => {
    const element = reportRef.current;
    const monthName = MONTH_FILTER_OPTIONS.find((m) => m.id === selectedMonth)?.name || 'General';

    let segmentLabel = 'Consolidado';
    if (filterType === 'owner') {
      segmentLabel = `Dueno_${selectedFilter === 'all' ? 'Todos' : selectedFilter.replace(/\s+/g, '_')}`;
    } else if (filterType === 'cabin') {
      const selectedCabin = cabins.find((c) => String(c.id) === String(selectedFilter));
      segmentLabel = `Cabana_${selectedFilter === 'all' ? 'Todas' : selectedCabin?.name.replace(/\s+/g, '_') || selectedFilter}`;
    }

    const opt = {
      margin: [0.4, 0.4, 0.4, 0.4],
      filename: `Reporte_${segmentLabel}_${monthName}_${selectedYear}.pdf`,
      image: { type: 'jpeg', quality: 0.98 },
      html2canvas: { scale: 2 },
      jsPDF: { unit: 'in', format: 'letter', orientation: 'landscape' }
    };

    html2pdf().set(opt).from(element).save();
  };

  return (
    <div className="reports-page">
      <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h1>Reportes y Analítica</h1>
          <p className="text-secondary">Informes de ingresos segmentados por Dueño y Cabañas.</p>
        </div>
        <button
          className="btn btn-primary"
          onClick={handleExportPDF}
          disabled={filteredReservations.length === 0}
        >
          <Download size={20} /> Exportar Reporte a PDF
        </button>
      </div>

      <div className="card glass-panel filter-section" style={{ marginBottom: '1.5rem' }}>
        <div className="filter-header" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1rem' }}>
          <Filter size={20} color="var(--accent-primary)" />
          <h3 style={{ margin: 0 }}>Filtros de Reporte y Segmentación</h3>
        </div>

        <div className="filter-controls" style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap', alignItems: 'flex-end' }}>
          <div className="form-group" style={{ flex: '1', minWidth: '160px' }}>
            <label className="form-label">Segmentar por:</label>
            <select
              className="form-input"
              value={filterType}
              onChange={(e) => {
                setFilterType(e.target.value);
                setSelectedFilter('all');
              }}
            >
              <option value="all">Consolidado General</option>
              <option value="owner">Por Dueño / Propietario</option>
              <option value="cabin">Por Cabaña</option>
            </select>
          </div>

          {filterType !== 'all' && (
            <div className="form-group" style={{ flex: '1.5', minWidth: '180px' }}>
              <label className="form-label">Seleccionar {filterType === 'owner' ? 'Dueño' : 'Cabaña'}:</label>
              <select
                className="form-input"
                value={selectedFilter}
                onChange={(e) => setSelectedFilter(e.target.value)}
              >
                <option value="all">Todos los {filterType === 'owner' ? 'dueños' : 'alojamientos'}</option>
                {filterType === 'owner'
                  ? owners.map((o) => <option key={o} value={o}>{o}</option>)
                  : cabins.map((c) => <option key={c.id} value={c.id}>{c.name} ({getCabinOwner(c)})</option>)}
              </select>
            </div>
          )}

          <div className="form-group" style={{ flex: '1', minWidth: '140px' }}>
            <label className="form-label">Mes:</label>
            <select className="form-input" value={selectedMonth} onChange={(e) => setSelectedMonth(e.target.value)}>
              {MONTH_FILTER_OPTIONS.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
          </div>

          <div className="form-group" style={{ flex: '0.8', minWidth: '100px' }}>
            <label className="form-label">Año:</label>
            <input
              type="number"
              className="form-input"
              value={selectedYear}
              onChange={(e) => setSelectedYear(e.target.value)}
              min="2020"
              max="2100"
            />
          </div>
        </div>
      </div>

      <div className="report-results" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 220px), 1fr))', gap: '1rem', marginBottom: '1.5rem' }}>
        <div className="stat-card glass-panel" style={{ borderLeft: '4px solid #556B2F' }}>
          <div className="stat-icon" style={{ color: '#556B2F', background: 'rgba(85,107,47,0.1)' }}><Home size={24} /></div>
          <div className="stat-info">
            <span className="stat-label">Estadías Confirmadas</span>
            <h2 className="stat-value" style={{ color: '#556B2F' }}>{filteredReservations.length}</h2>
            <small style={{ color: 'var(--text-secondary)' }}>reservas en el período</small>
          </div>
        </div>

        <div className="stat-card glass-panel" style={{ borderLeft: '4px solid #27ae60', background: 'linear-gradient(135deg, rgba(39,174,96,0.05), transparent)' }}>
          <div className="stat-icon" style={{ color: '#27ae60', background: 'rgba(39,174,96,0.15)' }}><DollarSign size={24} /></div>
          <div className="stat-info">
            <span className="stat-label">Ingresos Cabañas</span>
            <h2 className="stat-value text-success" style={{ fontSize: '1.6rem' }}>${totalIncome.toLocaleString('es-CL')}</h2>
            <small style={{ color: 'var(--text-secondary)', fontWeight: 'bold' }}>Total Filtrado</small>
          </div>
        </div>
      </div>

      <div className="card glass-panel" ref={reportRef} style={{ background: '#fff', color: '#333', padding: '1.5rem' }}>
        <div style={{ marginBottom: '1.5rem', borderBottom: '2px solid #2c4c3b', paddingBottom: '1rem', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: '1rem' }}>
          <div>
            <h2 style={{ color: '#2c4c3b', margin: '0 0 0.25rem 0' }}>Reporte Operativo y Financiero de Cabañas</h2>
            <p style={{ margin: 0, color: '#666', fontSize: '0.9rem' }}>
              Segmento:{' '}
              <strong>
                {filterType === 'all'
                  ? 'Consolidado General'
                  : filterType === 'owner'
                    ? `Por Dueño (${selectedFilter === 'all' ? 'Todos los dueños' : selectedFilter})`
                    : `Por Cabaña (${selectedFilter === 'all' ? 'Todas' : cabins.find((c) => String(c.id) === String(selectedFilter))?.name || selectedFilter})`}
              </strong>{' '}
              | Período:{' '}
              <strong>
                {selectedMonth === 'all'
                  ? `Año Completo ${selectedYear}`
                  : `${MONTH_FILTER_OPTIONS.find((m) => m.id === selectedMonth)?.name} ${selectedYear}`}
              </strong>
            </p>
          </div>
          <div style={{ textAlign: 'right' }}>
            <h3 style={{ margin: 0, color: '#16a34a', fontSize: '1.4rem' }}>
              Total: ${totalIncome.toLocaleString('es-CL')}
            </h3>
            <span style={{ fontSize: '0.8rem', color: '#64748b' }}>
              {filteredReservations.length} estadías confirmadas
            </span>
          </div>
        </div>

        <div>
          <h3 style={{ color: '#2c4c3b', borderBottom: '1px solid #cbd5e1', paddingBottom: '0.5rem', marginBottom: '1rem', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
            <span>🏠 Estadías y Reservas de Cabañas</span>
            <span style={{ fontSize: '0.9rem', color: '#556B2F' }}>Subtotal: ${totalIncome.toLocaleString('es-CL')} ({filteredReservations.length} estadías)</span>
          </h3>

          {filteredReservations.length === 0 ? (
            <p style={{ color: '#94a3b8', fontStyle: 'italic', fontSize: '0.9rem' }}>
              No hay reservas de cabañas confirmadas en este período/segmento.
            </p>
          ) : (
            <div className="table-responsive" style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.85rem' }}>
                <thead style={{ background: '#f8fafc', borderBottom: '2px solid #cbd5e1' }}>
                  <tr>
                    <th style={{ padding: '8px 12px', color: '#475569' }}>Cliente</th>
                    <th style={{ padding: '8px 12px', color: '#475569' }}>Cabaña</th>
                    <th style={{ padding: '8px 12px', color: '#475569' }}>Propietario / Dueño</th>
                    <th style={{ padding: '8px 12px', color: '#475569' }}>Check-In (Llegada)</th>
                    <th style={{ padding: '8px 12px', color: '#475569' }}>Check-Out (Salida)</th>
                    <th style={{ padding: '8px 12px', color: '#475569' }}>Vuelos (In / Out)</th>
                    <th style={{ padding: '8px 12px', color: '#475569', textAlign: 'center' }}>Pax (A/N/B)</th>
                    <th style={{ padding: '8px 12px', color: '#475569', textAlign: 'right' }}>Total ($)</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredReservations.map((res) => {
                    const cabin = cabins.find((c) => c.id === res.cabinId);
                    return (
                      <tr key={res.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                        <td style={{ padding: '8px 12px', fontWeight: 'bold' }}>{res.clientName}</td>
                        <td style={{ padding: '8px 12px' }}>
                          <span style={{ background: cabin?.color ? `${cabin.color}20` : '#e2e8f0', color: cabin?.color || '#334155', padding: '2px 6px', borderRadius: '4px', fontWeight: 'bold' }}>
                            {cabin?.name || 'Cabaña'}
                          </span>
                        </td>
                        <td style={{ padding: '8px 12px', color: '#64748b' }}>{getCabinOwner(cabin)}</td>
                        <td style={{ padding: '8px 12px', color: '#16a34a', fontWeight: 'bold' }}>
                          {formatSafeDate(res.startDate, 'dd/MM/yyyy')}
                        </td>
                        <td style={{ padding: '8px 12px', color: '#dc2626', fontWeight: 'bold' }}>
                          {formatSafeDate(res.endDate, 'dd/MM/yyyy')}
                        </td>
                        <td style={{ padding: '8px 12px', color: '#64748b' }}>
                          In: <strong>{res.flightIn || '--'}</strong> | Out: <strong>{res.flightOut || '--'}</strong>
                        </td>
                        <td style={{ padding: '8px 12px', textAlign: 'center' }}>
                          {res.adults || 0} / {res.childrenCount || 0} / {res.babiesCount || 0}
                        </td>
                        <td style={{ padding: '8px 12px', textAlign: 'right', fontWeight: 'bold', color: '#16a34a' }}>
                          ${Number(res.totalCost).toLocaleString('es-CL')}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default Reports;
