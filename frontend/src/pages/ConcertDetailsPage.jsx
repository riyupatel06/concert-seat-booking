import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import api from '../services/api';

export default function ConcertDetailsPage() {
  const { id } = useParams();
  const [concert, setConcert] = useState(null);
  const [seats, setSeats] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const fetchDetails = async () => {
      try {
        const [concertRes, seatsRes] = await Promise.all([
          api.get(`/concerts/${id}`),
          api.get(`/seats/${id}`),
        ]);
        setConcert(concertRes.data);
        setSeats(seatsRes.data);
      } catch (err) {
        setError(err.response?.data?.message || 'Failed to load concert details');
      } finally {
        setLoading(false);
      }
    };
    fetchDetails();
  }, [id]);

  if (loading) return <div className="loading">Loading concert details...</div>;
  if (error) return <div className="alert alert-error">{error}</div>;
  if (!concert) return null;

  const rows = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J'];

  return (
    <div>
      <div className="card" style={{ marginBottom: 24 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 16 }}>
          <div>
            <h1 style={{ fontSize: '1.8rem', marginBottom: 8 }}>{concert.title}</h1>
            <p style={{ color: 'var(--muted)', marginBottom: 14 }}>{concert.description}</p>
            <div className="concert-meta">
              <span>📍 Venue: {concert.venue}</span>
              <span>📅 Date: {new Date(concert.date).toLocaleString('en-IN', { dateStyle: 'full', timeStyle: 'short' })}</span>
              <span>🎟️ Ticket Price: <strong>₹{concert.ticketPrice}</strong> per seat</span>
              <span>💺 Available Seats: <strong>{concert.availableSeats}</strong> / {concert.totalSeats}</span>
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center' }}>
            <Link to={`/concerts/${concert._id}/seats`} className="btn btn-primary">
              Select Seats
            </Link>
          </div>
        </div>
      </div>

      <div className="card">
        <h2 style={{ marginBottom: 12 }}>Visual Seat Layout Preview</h2>
        <div className="legend">
          <div className="legend-item">
            <span className="legend-box seat-available"></span> Available
          </div>
          <div className="legend-item">
            <span className="legend-box seat-held"></span> Temporarily Held
          </div>
          <div className="legend-item">
            <span className="legend-box seat-sold"></span> Sold
          </div>
        </div>

        <div className="stage-banner">STAGE</div>

        <div className="seat-grid">
          {rows.map((row) => (
            <div key={row} className="seat-row">
              <span className="row-label">{row}</span>
              {seats
                .filter((s) => s.seatNumber.startsWith(row))
                .map((seat) => {
                  const cls =
                    seat.status === 'SOLD'
                      ? 'seat-sold'
                      : seat.status === 'HELD'
                      ? 'seat-held'
                      : 'seat-available';
                  return (
                    <button key={seat._id} className={`seat-btn ${cls}`} disabled>
                      {seat.seatNumber}
                    </button>
                  );
                })}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
