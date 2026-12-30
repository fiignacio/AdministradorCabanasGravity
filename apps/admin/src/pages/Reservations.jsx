import { useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, Edit2, Trash2, Upload, Archive, ArchiveRestore, Search, FilterX, FileText, MessageCircle } from 'lucide-react';
import { ICAL_PROVIDER_LABELS } from '@cabanas/shared';
import { parseSpreadsheetFile } from '../services/spreadsheetImportService';
import { mapSpreadsheetRowsToReservations } from '../services/reservationImportService';
import { useStore } from '../store/useStore';
import ReservationModal from '../components/ReservationModal';
import WhatsAppModal from '../components/WhatsAppModal';
import { parseSafeDate, formatSafeDate } from '../utils/dateUtils';
import './Reservations.css';

const Reservations = () => {
  const {
    reservations,
    cabins,
    prices,
    seasonConfig,
    discountConfig,
    referrers,
    deleteReservation,
    addReservation,
    updateReservation
  } = useStore();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingReservation, setEditingReservation] = useState(null);
  const [waModalOpen, setWaModalOpen] = useState(false);
  const [waReservation, setWaReservation] = useState(null);
  const [showArchived, setShowArchived] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterDate, setFilterDate] = useState('');
  const [sortOrder, setSortOrder] = useState('asc');
  const fileInputRef = useRef(null);
  const navigate = useNavigate();

  const handleGenerateCarta = (res) => {
    navigate('/admin/tools/passengers', { state: { reservation: res } });
  };

  const handleAddNew = () => {
    setEditingReservation(null);
    setIsModalOpen(true);
  };

  const handleEdit = (res) => {
    setEditingReservation(res);
    setIsModalOpen(true);
  };

  const handleOpenWhatsApp = (res) => {
    setWaReservation(res);
    setWaModalOpen(true);
  };

  const handleDelete = (id) => {
    if (window.confirm('¿Está seguro de que desea eliminar esta reserva de forma permanente?')) {
      deleteReservation(id);
    }
  };

  const handleToggleArchive = (res) => {
    updateReservation(res.id, { 
      status: res.status === 'archived' ? (res.isBlock ? 'blocked' : 'confirmed') : 'archived' 
    });
  };

  const getCabinName = (cabinId) => cabins.find(c => c.id === cabinId)?.name || 'Desconocida';

  // Lógica de importación segura (.xlsx / .csv)
  const handleImportExcel = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const data = await parseSpreadsheetFile(file);
      processExcelData(data);
    } catch (err) {
      console.error('Error al leer planilla:', err);
      alert(err instanceof Error ? err.message : 'Error al procesar el archivo seleccionado.');
    } finally {
      e.target.value = ''; // Reset input
    }
  };

  const processExcelData = (data) => {
    if (!data || data.length === 0) {
      alert('El archivo está vacío.');
      return;
    }

    const { reservations: mappedRows, skippedCount } = mapSpreadsheetRowsToReservations({
      rows: data,
      cabins,
      prices,
      seasonConfig,
      discountConfig
    });

    mappedRows.forEach((rowPayload) => addReservation(rowPayload));

    const skippedNotice = skippedCount > 0 ? ` (${skippedCount} filas omitidas por fechas inválidas).` : '.';
    alert(`Importación completada: Se añadieron ${mappedRows.length} reservas${skippedNotice}`);
  };

  const displayedReservations = reservations.filter(r => {
    // 1. Filtrar por estado (Historial vs Activas)
    if (showArchived ? r.status !== 'archived' : r.status === 'archived') return false;

    // 2. Filtrar por fecha de llegada
    if (filterDate && r.startDate !== filterDate) return false;

    // 3. Filtrar por texto (Buscador)
    if (searchTerm) {
      const term = searchTerm.toLowerCase();
      const cabinName = getCabinName(r.cabinId).toLowerCase();
      const client = (r.clientName || '').toLowerCase();
      
      if (!client.includes(term) && !cabinName.includes(term)) {
        return false;
      }
    }
    
    return true;
  }).sort((a, b) => {
    const timeA = new Date(a.startDate).getTime();
    const timeB = new Date(b.startDate).getTime();
    return sortOrder === 'asc' ? timeA - timeB : timeB - timeA;
  });

  return (
    <div className="reservations-page">
      <div className="page-header">
        <h1>{showArchived ? 'Historial de Reservas (Archivadas)' : 'Gestión de Reservas'}</h1>
        <div className="reservations-header-actions">
          <button className={`btn ${showArchived ? 'btn-primary' : 'btn-secondary'}`} onClick={() => setShowArchived(!showArchived)}>
            {showArchived ? <ArchiveRestore size={20} /> : <Archive size={20} />}
            {showArchived ? 'Ver Activas' : 'Ver Historial'}
          </button>
          <input 
            type="file" 
            accept=".xlsx, .csv" 
            ref={fileInputRef} 
            onChange={handleImportExcel} 
            style={{ display: 'none' }} 
          />
          <button className="btn btn-secondary" onClick={() => fileInputRef.current.click()}>
            <Upload size={20} />
            Importar Excel
          </button>
          <button className="btn btn-primary" onClick={handleAddNew}>
            <Plus size={20} />
            Nueva Reserva
          </button>
        </div>
      </div>

      <div className="card glass-panel reservations-toolbar">
        <div className="reservations-search-box">
          <Search size={20} color="var(--text-secondary)" style={{ marginRight: '10px', flexShrink: 0 }} />
          <input 
            type="text" 
            placeholder="Buscar por cliente o cabaña..." 
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            style={{ background: 'transparent', border: 'none', color: 'var(--text-primary)', outline: 'none', width: '100%', minWidth: 0 }}
          />
        </div>
        <div className="reservations-filter-controls">
          <label style={{ color: 'var(--text-secondary)', fontSize: '0.88rem', fontWeight: 600 }}>Llegada:</label>
          <input 
            type="date" 
            className="form-input" 
            value={filterDate}
            onChange={(e) => setFilterDate(e.target.value)}
          />
          <select 
            className="form-input" 
            value={sortOrder} 
            onChange={(e) => setSortOrder(e.target.value)}
            style={{ cursor: 'pointer' }}
          >
            <option value="asc">Orden: Próximas primero</option>
            <option value="desc">Orden: Más lejanas primero</option>
          </select>
          {(searchTerm || filterDate) && (
            <button className="btn-icon" onClick={() => { setSearchTerm(''); setFilterDate(''); }} title="Limpiar filtros">
              <FilterX size={20} color="var(--danger)" />
            </button>
          )}
        </div>
      </div>

      <div className="card glass-panel table-container">
        {displayedReservations.length === 0 ? (
          <div className="empty-state">
            <p>{showArchived ? 'No hay reservas en el historial.' : 'No hay reservas registradas. ¡Crea la primera!'}</p>
          </div>
        ) : (
          <div className="table-responsive-wrapper">
            <table className="reservations-table">
            <thead>
              <tr>
                <th>Cliente</th>
                <th>Cabaña</th>
                <th>Llegada</th>
                <th>Salida</th>
                <th>Noches</th>
                <th>Huéspedes</th>
                <th>Costo Total</th>
                <th>Historial</th>
                <th>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {displayedReservations.map(res => {
                const sDate = parseSafeDate(res.startDate);
                const eDate = parseSafeDate(res.endDate);
                const nights = Math.max(1, Math.ceil(Math.abs(eDate - sDate) / (1000 * 60 * 60 * 24)));
                
                const guestsArr = [];
                if (res.adults > 0) guestsArr.push(`${res.adults} Ad.`);
                if (res.childrenCount > 0) guestsArr.push(`${res.childrenCount} Niñ.`);
                if (res.babiesCount > 0) guestsArr.push(`${res.babiesCount} Beb.`);
                const guestsStr = guestsArr.join(', ') || '0';
                const referrerObj = res.referrerId ? referrers?.find(r => r.id === res.referrerId) : null;

                return (
                  <tr key={res.id} style={referrerObj ? { borderLeft: '4px solid #8b5cf6', background: 'rgba(139, 92, 246, 0.03)' } : {}}>
                    <td>
                      <strong>{res.clientName}</strong>
                      {res.external_source && (
                        <div style={{ marginTop: '2px' }}>
                          <span style={{ fontSize: '0.72rem', background: 'rgba(37, 99, 235, 0.12)', border: '1px solid rgba(37, 99, 235, 0.3)', color: '#1d4ed8', padding: '2px 6px', borderRadius: '6px', fontWeight: '700', display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                            🌐 {ICAL_PROVIDER_LABELS[res.external_source] || res.external_source} (iCal)
                          </span>
                        </div>
                      )}
                      {referrerObj && (
                        <div style={{ marginTop: '2px' }}>
                          <span style={{ fontSize: '0.72rem', background: 'rgba(139, 92, 246, 0.12)', border: '1px solid rgba(139, 92, 246, 0.3)', color: '#7c3aed', padding: '2px 6px', borderRadius: '6px', fontWeight: '700', display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                            🤝 {referrerObj.name}
                          </span>
                        </div>
                      )}
                    </td>
                    <td>{getCabinName(res.cabinId)}</td>
                    <td>{formatSafeDate(res.startDate)}</td>
                    <td>{formatSafeDate(res.endDate)}</td>
                    <td>{nights} {nights === 1 ? 'noche' : 'noches'}</td>
                    <td style={{ fontSize: '0.85rem' }}>{guestsStr}</td>
                    <td className="price-cell">${Number(res.totalCost).toLocaleString('es-CL')}</td>
                    <td style={{ textAlign: 'center' }}>
                      <input 
                        type="checkbox" 
                        checked={res.status === 'archived'} 
                        onChange={() => handleToggleArchive(res)} 
                        style={{ cursor: 'pointer', width: '18px', height: '18px' }}
                        title={res.status === 'archived' ? 'Restaurar a activas' : 'Mover al historial'}
                      />
                    </td>
                    <td>
                      <div className="actions" style={{ display: 'flex', gap: '0.5rem' }}>
                        {res.clientPhone && !res.isBlock && (
                          <button 
                            type="button"
                            onClick={() => handleOpenWhatsApp(res)}
                            className="btn-icon" 
                            style={{ color: '#25D366', background: 'rgba(37,211,102,0.1)' }} 
                            title="Enviar WhatsApp"
                          >
                            <MessageCircle size={18} />
                          </button>
                        )}
                        <button className="btn-icon" style={{ color: 'var(--accent-primary)', background: 'rgba(59,130,246,0.1)' }} onClick={() => handleGenerateCarta(res)} title="Carta de Invitación">
                          <FileText size={18} />
                        </button>
                        <button
                          type="button"
                          className="btn-icon"
                          onClick={() => handleEdit(res)}
                          title="Editar"
                          aria-label="Editar reserva"
                        >
                          <Edit2 size={18} />
                        </button>
                        <button
                          type="button"
                          className="btn-icon danger"
                          onClick={() => handleDelete(res.id)}
                          title="Eliminar"
                          aria-label="Eliminar reserva"
                        >
                          <Trash2 size={18} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          </div>
        )}
      </div>

      <ReservationModal 
        isOpen={isModalOpen} 
        onClose={() => setIsModalOpen(false)} 
        reservationToEdit={editingReservation}
      />

      <WhatsAppModal 
        isOpen={waModalOpen}
        onClose={() => setWaModalOpen(false)}
        reservation={waReservation}
        contextName={waReservation ? getCabinName(waReservation.cabinId) : ''}
      />
    </div>
  );
};

export default Reservations;
