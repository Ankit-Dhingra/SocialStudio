import React from 'react';
import { Coins } from 'lucide-react';
import { BuyTab } from './BuyTab.jsx';
import { HistoryTab } from './HistoryTab.jsx';
import { PaymentsTab } from './PaymentsTab.jsx';
import { formatCredits } from './format.js';
import '../../styles/create-reel.css';

const TABS = [
  { id: 'buy', label: 'Buy credits' },
  { id: 'history', label: 'Credit history' },
  { id: 'payments', label: 'Payments' },
];

// Studio / Credits: the balance on top of every tab; buy packs, see every credit change, see every payment.
export function Credits({ credits, tab, onTabChange, selectedPlanId, onPurchased, onOpenReel, returnedOrder }) {
  return (
    <div className="cr bc">
      <header className="cr-header">
        <div>
          <nav className="cr-crumbs" aria-label="Breadcrumb"><span>Studio</span><span aria-hidden="true">/</span><span className="current">Credits</span></nav>
          <h1>Credits</h1>
        </div>
      </header>

      <section className="bc-balance">
        <div>
          <span className="bc-balance-label"><Coins size={15} /> Your credits</span>
          <strong>{formatCredits(credits)}</strong>
        </div>
        <p>1 credit makes 1 reel. Credits never expire.</p>
      </section>

      <div className="cl-tabs" role="tablist" aria-label="Credits">
        {TABS.map(item => (
          <button key={item.id} type="button" role="tab" aria-selected={tab === item.id}
            className={`cl-tab${tab === item.id ? ' active' : ''}`} onClick={() => onTabChange(item.id)}>
            {item.label}
          </button>
        ))}
      </div>

      {tab === 'buy' && <BuyTab key={selectedPlanId || 'all'} selectedPlanId={selectedPlanId} onPurchased={onPurchased} returnedOrder={returnedOrder} />}
      {tab === 'history' && <HistoryTab credits={credits} onOpenReel={onOpenReel} />}
      {tab === 'payments' && <PaymentsTab credits={credits} onBuy={() => onTabChange('buy')} />}
    </div>
  );
}
