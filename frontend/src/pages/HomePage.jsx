import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../services/api';

export default function HomePage() {
  const [concerts, setConcerts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const fetchConcerts = async () => {
      try {
        const { data } = await api.get('/concerts');
        setConcerts(data);
      } catch (err) {
        setError(err.response?.data?.message || 'Failed to load concerts');
      } finally {
        setLoading(false);
      }
    };
    fetchConcerts();
  }, []);

  if (loading) return <div className="loading">Loading upcoming concerts...</div>;

  return (
    <div>
      <div className="page-header">
        <h1>Upcoming Concerts</h1>
        <p>Browse live shows, pick your favorite seats, and book in seconds.</p>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      <div className="concert-grid">
        {concerts.map((concert) => (
          <div key={concert._id} className="card concert-card">
            <div>
              <h2 className="concert-title">{concert.title}</h2>
              <p style={{ color: 'var(--muted)', fontSize: '0.92rem' }}>{concert.description}</p>
              <div className="concert-meta">
                <span>📍 {concert.venue}</span>
                <span>📅 {new Date(concert.date).toLocaleDateString('en-IN', { dateStyle: 'medium' })}</span>
                <span>
                  💺 <strong>{concert.availableSeats}</strong> / {concert.totalSeats} seats available
                </span>
              </div>
            </div>

            <div className="concert-footer">
              <span className="price-tag">₹{concert.ticketPrice}</span>
              <Link to={`/concerts/${concert._id}`} className="btn btn-primary">
                Book Now
              </Link>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
