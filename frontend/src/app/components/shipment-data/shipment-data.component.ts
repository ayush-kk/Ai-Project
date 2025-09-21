import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { ShipmentService } from '../../services/shipment.service';
import { Shipment } from '../../models/shipment.model';
import { ShipmentDataSidebarComponent } from '../shipment-data-sidebar/shipment-data-sidebar.component';

@Component({
  selector: 'app-shipment-data',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, ShipmentDataSidebarComponent],
  template: `
    <div class="app-container">
      <app-shipment-data-sidebar></app-shipment-data-sidebar>

      <div class="content-container">
        <div class="shipment-container">
          <div class="header">
            <h1>My Shipments</h1>
            <p class="subtitle">Track and manage all your eco-friendly shipments</p>
          </div>

          <!-- Loading State -->
          <div *ngIf="loading" class="loading-container">
            <div class="spinner"></div>
            <p>Loading your shipments...</p>
          </div>

          <!-- Error State -->
          <div *ngIf="error && !loading" class="error-container">
            <div class="error-message">
              <h3>⚠️ Unable to load shipments</h3>
              <p>{{ error }}</p>
              <button class="retry-btn" (click)="loadShipments()">Retry</button>
            </div>
          </div>

          <!-- Main Content -->
          <div *ngIf="!loading && !error">
            <div class="filters-container">
              <div class="status-filters">
                <button 
                  [class.active]="currentFilter === 'All'" 
                  (click)="filterShipments('All')"
                  class="filter-btn">
                  All ({{ statusCounts['All'] }})
                </button>
                <button 
                  [class.active]="currentFilter === 'Processing'" 
                  (click)="filterShipments('Processing')"
                  class="filter-btn">
                  Processing ({{ statusCounts['Processing'] }})
                </button>
                <button 
                  [class.active]="currentFilter === 'In Transit'" 
                  (click)="filterShipments('In Transit')"
                  class="filter-btn">
                  In Transit ({{ statusCounts['In Transit'] }})
                </button>
                <button 
                  [class.active]="currentFilter === 'Delivered'" 
                  (click)="filterShipments('Delivered')"
                  class="filter-btn">
                  Delivered ({{ statusCounts['Delivered'] }})
                </button>
              </div>
              <div class="search-container">
                <input 
                  type="text" 
                  placeholder="Search shipments..." 
                  (input)="onSearch($event)"
                  class="search-input">
              </div>
            </div>

            <!-- Empty State -->
            <div *ngIf="filteredShipments.length === 0" class="empty-state">
              <div class="empty-message">
                <h3>📦 No shipments found</h3>
                <p *ngIf="currentFilter === 'All'">You haven't created any shipments yet.</p>
                <p *ngIf="currentFilter !== 'All'">No shipments with status "{{ currentFilter }}".</p>
                <button class="create-shipment-btn" routerLink="/shipment">
                  Create Your First Shipment
                </button>
              </div>
            </div>

            <!-- Shipments Grid -->
            <div class="shipments-grid" *ngIf="filteredShipments.length > 0">
              <div class="shipment-card" *ngFor="let shipment of filteredShipments">
                <div class="shipment-header">
                  <div class="shipment-id">
                    <h3>{{ shipment.id }}</h3>
                    <span class="shipment-date">{{ shipment.date }}</span>
                  </div>
                  <div class="shipment-status" [ngClass]="shipment.status.toLowerCase().replace(' ', '-')">
                    {{ shipment.status }}
                  </div>
                </div>

                <div class="shipment-route">
                  <div class="location">
                    <i class="location-icon origin"></i>
                    <span>{{ shipment.origin }}</span>
                  </div>
                  <div class="route-arrow">→</div>
                  <div class="location">
                    <i class="location-icon destination"></i>
                    <span>{{ shipment.destination }}</span>
                  </div>
                </div>

                <div class="shipment-details">
                  <div class="transport-type">
                    <i class="transport-icon"></i>
                    <span>{{ shipment.transportType }}</span>
                  </div>
                  <div class="weight">
                    <i class="weight-icon"></i>
                    <span>{{ shipment.weight }} tons</span>
                  </div>
                </div>

                <div class="shipment-metrics">
                  <div class="metric">
                    <div class="metric-label">Cost</div>
                    <div class="metric-value cost">{{ shipment.cost | currency:'USD':'symbol' }}</div>
                  </div>
                  <div class="metric">
                    <div class="metric-label">CO<sub>2</sub> Emissions</div>
                    <div class="metric-value emissions">{{ shipment.co2Emissions }}{{ shipment.co2Unit }}</div>
                  </div>
                  <div class="metric">
                    <div class="metric-label">Eco Score</div>
                    <div class="metric-value eco-score" [ngClass]="shipment.ecoScore >= 90 ? 'high' : shipment.ecoScore >= 70 ? 'medium' : 'low'">
                      {{ shipment.ecoScore }}/100
                    </div>
                  </div>
                </div>

                <div class="estimated-delivery" *ngIf="shipment.estimatedDelivery">
                  <span class="delivery-label">Estimated Delivery:</span>
                  <span class="delivery-date">{{ shipment.estimatedDelivery }}</span>
                </div>

                <div class="shipment-actions">
                  <button class="action-btn view-details" (click)="viewShipmentDetails(shipment.id)">
                    <i class="view-icon"></i>
                    View Details
                  </button>
                  <button class="action-btn download-invoice" 
                          [disabled]="downloadingInvoice === shipment.id"
                          (click)="downloadInvoice(shipment.id)">
                    <i class="download-icon"></i>
                    {{ downloadingInvoice === shipment.id ? 'Downloading...' : 'Download Invoice' }}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Shipment Details Modal -->
    <div class="modal-overlay" *ngIf="showDetailsModal" (click)="closeDetailsModal()">
      <div class="modal-container" (click)="$event.stopPropagation()">
        <div class="modal-header">
          <h2>📦 Shipment Details</h2>
          <button class="close-btn" (click)="closeDetailsModal()">
            <span class="material-icons">close</span>
          </button>
        </div>
        
        <div class="modal-body" *ngIf="selectedShipment">
          <!-- Shipment Overview -->
          <div class="detail-section">
            <h3>📋 Overview</h3>
            <div class="detail-grid">
              <div class="detail-item">
                <label>Shipment ID:</label>
                <span class="shipment-id-text">{{ selectedShipment.id }}</span>
              </div>
              <div class="detail-item">
                <label>Date Created:</label>
                <span>{{ selectedShipment.date }}</span>
              </div>
              <div class="detail-item">
                <label>Status:</label>
                <span class="status-badge" [ngClass]="selectedShipment.status.toLowerCase().replace(' ', '-')">
                  {{ selectedShipment.status }}
                </span>
              </div>
              <div class="detail-item" *ngIf="selectedShipment.trackingNumber">
                <label>Tracking Number:</label>
                <span class="tracking-number">{{ selectedShipment.trackingNumber }}</span>
              </div>
            </div>
          </div>

          <!-- Route Information -->
          <div class="detail-section">
            <h3>🗺️ Route Information</h3>
            <div class="route-visual">
              <div class="route-point origin">
                <div class="point-icon"></div>
                <div class="point-info">
                  <div class="point-label">Origin</div>
                  <div class="point-location">{{ selectedShipment.origin }}</div>
                </div>
              </div>
              <div class="route-line"></div>
              <div class="route-point destination">
                <div class="point-icon"></div>
                <div class="point-info">
                  <div class="point-label">Destination</div>
                  <div class="point-location">{{ selectedShipment.destination }}</div>
                </div>
              </div>
            </div>
            <div class="detail-grid">
              <div class="detail-item">
                <label>Transport Mode:</label>
                <span>{{ selectedShipment.transportType }}</span>
              </div>
              <div class="detail-item">
                <label>Weight:</label>
                <span>{{ selectedShipment.weight }} tons</span>
              </div>
              <div class="detail-item" *ngIf="selectedShipment.estimatedDelivery">
                <label>Estimated Delivery:</label>
                <span>{{ selectedShipment.estimatedDelivery }}</span>
              </div>
            </div>
          </div>

          <!-- Environmental Impact -->
          <div class="detail-section">
            <h3>🌱 Environmental Impact</h3>
            <div class="environmental-metrics">
              <div class="env-metric">
                <div class="env-icon eco-score" [ngClass]="selectedShipment.ecoScore >= 90 ? 'excellent' : selectedShipment.ecoScore >= 70 ? 'good' : 'fair'">
                  {{ selectedShipment.ecoScore }}
                </div>
                <div class="env-label">Eco Score</div>
                <div class="env-description">Out of 100 points</div>
              </div>
              <div class="env-metric">
                <div class="env-icon emissions">
                  {{ selectedShipment.co2Emissions }}{{ selectedShipment.co2Unit }}
                </div>
                <div class="env-label">CO₂ Emissions</div>
                <div class="env-description">Total carbon footprint</div>
              </div>
              <div class="env-metric">
                <div class="env-icon cost">
                  {{ selectedShipment.cost | currency:'USD':'symbol' }}
                </div>
                <div class="env-label">Total Cost</div>
                <div class="env-description">Including eco initiatives</div>
              </div>
            </div>
          </div>

          <!-- Timeline -->
          <div class="detail-section">
            <h3>⏱️ Shipment Timeline</h3>
            <div class="timeline">
              <div class="timeline-item completed">
                <div class="timeline-dot"></div>
                <div class="timeline-content">
                  <div class="timeline-title">Shipment Created</div>
                  <div class="timeline-date">{{ selectedShipment.date }}</div>
                </div>
              </div>
              <div class="timeline-item" [class.completed]="selectedShipment.status !== 'Processing'">
                <div class="timeline-dot"></div>
                <div class="timeline-content">
                  <div class="timeline-title">Processing</div>
                  <div class="timeline-date">Preparing for transport</div>
                </div>
              </div>
              <div class="timeline-item" [class.completed]="selectedShipment.status === 'Delivered'">
                <div class="timeline-dot"></div>
                <div class="timeline-content">
                  <div class="timeline-title">In Transit</div>
                  <div class="timeline-date">On the way</div>
                </div>
              </div>
              <div class="timeline-item" [class.completed]="selectedShipment.status === 'Delivered'">
                <div class="timeline-dot"></div>
                <div class="timeline-content">
                  <div class="timeline-title">Delivered</div>
                  <div class="timeline-date" *ngIf="selectedShipment.estimatedDelivery">{{ selectedShipment.estimatedDelivery }}</div>
                  <div class="timeline-date" *ngIf="!selectedShipment.estimatedDelivery">Pending</div>
                </div>
              </div>
            </div>
          </div>

          <!-- Actions -->
          <div class="detail-section">
            <h3>🔧 Actions</h3>
            <div class="action-buttons">
              <button class="action-btn primary" (click)="downloadInvoice(selectedShipment.id)">
                <span class="material-icons">download</span>
                Download Invoice
              </button>
              <button class="action-btn secondary" *ngIf="selectedShipment.trackingNumber">
                <span class="material-icons">track_changes</span>
                Track Shipment
              </button>
              <button class="action-btn secondary">
                <span class="material-icons">support_agent</span>
                Contact Support
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .app-container {
      display: flex;
      height: 100vh;
      width: 100%;
      font-family: 'ubuntu', sans-serif !important;
    }

    .content-container {
      flex: 1;
      background-color: #f0f9f0; /* Light green background */
      overflow-y: auto;
      padding: 2rem;
      margin-left: 250px; /* Match the sidebar width */
      width: calc(100% - 250px);
      position: absolute;
      right: 0;
      top: 0;
      bottom: 0;
    }

    @media (max-width: 768px) {
      .content-container {
        margin-left: 70px; /* Match the collapsed sidebar width */
        width: calc(100% - 70px);
      }
    }

    /* Shipment Container Styles */
    .shipment-container {
      width: 100%;
    }

    .header {
      margin-bottom: 2rem;
    }

    .header h1 {
      font-size: 1.75rem;
      font-weight: 600;
      color: #111827;
      margin: 0 0 0.5rem 0;
    }

    .subtitle {
      color: #6b7280;
      margin: 0;
      font-weight: 600; /* Make the subtitle bold */
      font-size: 1.1rem; /* Slightly increase font size for better visibility */
    }

    /* Filters Styles */
    .filters-container {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 2rem;
    }

    .status-filters {
      display: flex;
      gap: 0.5rem;
    }

    .filter-btn {
      background-color: white;
      border: 1px solid #e5e7eb;
      border-radius: 0.5rem;
      padding: 0.5rem 1rem;
      color: #4b5563;
      font-size: 0.875rem;
      cursor: pointer;
      transition: all 0.2s ease;
    }

    .filter-btn.active {
      background-color: #10b981;
      border-color: #10b981;
      color: white;
    }

    .filter-btn:hover:not(.active) {
      background-color: #f9fafb;
    }

    .search-container {
      width: 100%;
      max-width: 300px;
    }

    .search-input {
      width: 100%;
      padding: 0.5rem 1rem;
      border: 1px solid #e5e7eb;
      border-radius: 0.5rem;
      font-size: 0.875rem;
    }

    /* Shipments Grid */
    .shipments-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(340px, 1fr));
      gap: 1.5rem;
    }

    .shipment-card {
      background-color: #fbfefb; /* Very light green for cards */
      border-radius: 0.75rem;
      box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);
      padding: 1.25rem;
      display: flex;
      flex-direction: column;
      gap: 1rem;
      transition: transform 0.2s ease, box-shadow 0.2s ease;
    }

    .shipment-card:hover {
      transform: translateY(-2px);
      box-shadow: 0 4px 6px rgba(0, 0, 0, 0.1);
    }

    /* Shipment Header */
    .shipment-header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
    }

    .shipment-id h3 {
      margin: 0;
      font-size: 1rem;
      font-weight: 600;
      font-family: monospace;
    }

    .shipment-date {
      display: block;
      font-size: 0.75rem;
      color: #6b7280;
      margin-top: 0.25rem;
    }

    .shipment-status {
      padding: 0.25rem 0.75rem;
      border-radius: 9999px;
      font-size: 0.75rem;
      font-weight: 500;
    }

    .shipment-status.delivered {
      background-color: #d1fae5;
      color: #065f46;
    }

    .shipment-status.in-transit {
      background-color: #fef3c7;
      color: #92400e;
    }

    .shipment-status.processing {
      background-color: #e0f2fe;
      color: #0369a1;
    }

    /* Shipment Route */
    .shipment-route {
      display: flex;
      align-items: center;
      gap: 0.5rem;
    }

    .location {
      display: flex;
      align-items: center;
      gap: 0.5rem;
    }

    .location-icon {
      width: 10px;
      height: 10px;
      border-radius: 50%;
      display: inline-block;
    }

    .location-icon.origin {
      background-color: #10b981;
    }

    .location-icon.destination {
      background-color: #10b981; /* Changed from #ef4444 to green to match origin */
    }

    .route-arrow {
      color: #6b7280;
      margin: 0 0.25rem;
    }

    /* Shipment Details */
    .shipment-details {
      display: flex;
      gap: 1rem;
    }

    .transport-type, .weight {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      color: #4b5563;
      font-size: 0.875rem;
    }

    /* Shipment Metrics */
    .shipment-metrics {
      display: flex;
      gap: 1rem;
      flex-wrap: wrap;
      justify-content: space-between;
    }

    .metric {
      flex: 1;
      min-width: 80px;
    }

    .metric-label {
      font-size: 0.75rem;
      color: #6b7280;
      margin-bottom: 0.25rem;
    }

    .metric-value {
      font-weight: 600;
      font-size: 1rem;
    }

    .metric-value.cost {
      color: #111827;
    }

    .metric-value.emissions {
      color: #4b5563;
    }

    .metric-value.eco-score {
      display: inline-block;
      padding: 0.25rem 0.5rem;
      border-radius: 0.25rem;
      color: white;
      font-size: 0.875rem;
    }

    .metric-value.eco-score.high {
      background-color: #10b981;
    }

    .metric-value.eco-score.medium {
      background-color: #f59e0b;
    }

    .metric-value.eco-score.low {
      background-color: #ef4444;
    }

    /* Estimated Delivery */
    .estimated-delivery {
      font-size: 0.875rem;
      color: #4b5563;
    }

    .delivery-label {
      font-weight: 500;
    }

    /* Shipment Actions */
    .shipment-actions {
      display: flex;
      gap: 0.75rem;
      margin-top: 0.5rem;
    }

    .action-btn {
      flex: 1;
      padding: 0.5rem;
      border-radius: 0.5rem;
      border: 1px solid #e5e7eb;
      background-color: white;
      font-size: 0.875rem;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 0.5rem;
      cursor: pointer;
      transition: background-color 0.2s ease;
    }

    .action-btn:hover {
      background-color: #f9fafb;
    }

    .action-btn.view-details {
      color: #4b5563;
    }

    .action-btn.download-invoice {
      color: #10b981;
    }

    .loading-container {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      padding: 4rem 2rem;
      text-align: center;
    }

    .spinner {
      width: 40px;
      height: 40px;
      border: 4px solid #f3f4f6;
      border-left: 4px solid #10b981;
      border-radius: 50%;
      animation: spin 1s linear infinite;
      margin-bottom: 1rem;
    }

    @keyframes spin {
      0% { transform: rotate(0deg); }
      100% { transform: rotate(360deg); }
    }

    .error-container {
      display: flex;
      justify-content: center;
      padding: 4rem 2rem;
    }

    .error-message {
      text-align: center;
      padding: 2rem;
      background-color: #fef2f2;
      border-radius: 0.75rem;
      border: 1px solid #fecaca;
      max-width: 400px;
    }

    .error-message h3 {
      color: #dc2626;
      margin: 0 0 1rem 0;
    }

    .error-message p {
      color: #7f1d1d;
      margin: 0 0 1.5rem 0;
    }

    .retry-btn {
      background-color: #dc2626;
      color: white;
      border: none;
      padding: 0.75rem 1.5rem;
      border-radius: 0.5rem;
      cursor: pointer;
      font-weight: 500;
      transition: background-color 0.2s ease;
    }

    .retry-btn:hover {
      background-color: #b91c1c;
    }

    .empty-state {
      display: flex;
      justify-content: center;
      padding: 4rem 2rem;
    }

    .empty-message {
      text-align: center;
      max-width: 400px;
    }

    .empty-message h3 {
      color: #4b5563;
      margin: 0 0 1rem 0;
      font-size: 1.5rem;
    }

    .empty-message p {
      color: #6b7280;
      margin: 0 0 2rem 0;
    }

    .create-shipment-btn {
      background-color: #10b981;
      color: white;
      border: none;
      padding: 0.75rem 1.5rem;
      border-radius: 0.5rem;
      cursor: pointer;
      font-weight: 500;
      text-decoration: none;
      display: inline-block;
      transition: background-color 0.2s ease;
    }

    .create-shipment-btn:hover {
      background-color: #059669;
    }

    .action-btn:disabled {
      opacity: 0.6;
      cursor: not-allowed;
    }

    .action-btn:disabled:hover {
      background-color: white;
    }

    @media (max-width: 1024px) {
      .filters-container {
        flex-direction: column;
        align-items: flex-start;
        gap: 1rem;
      }
      
      .search-container {
        width: 100%;
        max-width: none;
      }
    }

    @media (max-width: 768px) {
      .content-container {
        padding: 1rem;
      }
      
      .shipments-grid {
        grid-template-columns: 1fr;
      }
      
      .status-filters {
        flex-wrap: wrap;
      }
      
      .filter-btn {
        flex: 1;
        text-align: center;
      }
    }

    /* Modal Styles */
    .modal-overlay {
      position: fixed;
      top: 0;
      left: 0;
      right: 0;
      bottom: 0;
      background-color: rgba(0, 0, 0, 0.7);
      display: flex;
      align-items: center;
      justify-content: center;
      z-index: 1000;
    }

    .modal-container {
      background-color: #fbfefb; /* Very light green for modal */
      border-radius: 0.75rem;
      box-shadow: 0 4px 8px rgba(0, 0, 0, 0.1);
      width: 90%;
      max-width: 800px;
      padding: 2rem;
      position: relative;
    }

    .modal-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 1.5rem;
    }

    .modal-header h2 {
      font-size: 1.5rem;
      font-weight: 600;
      margin: 0;
    }

    .close-btn {
      background: none;
      border: none;
      cursor: pointer;
      font-size: 1.25rem;
      color: #6b7280;
      transition: color 0.2s ease;
    }

    .close-btn:hover {
      color: #111827;
    }

    .modal-body {
      max-height: 60vh;
      overflow-y: auto;
    }

    /* Detail Section Styles */
    .detail-section {
      margin-bottom: 2rem;
    }

    .detail-section h3 {
      font-size: 1.25rem;
      font-weight: 500;
      margin: 0 0 1rem 0;
      position: relative;
    }

    .detail-section h3:after {
      content: '';
      position: absolute;
      width: 100%;
      height: 2px;
      bottom: -4px;
      left: 0;
      background: linear-gradient(to right, #10b981, #3b82f6);
    }

    .detail-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
      gap: 1rem;
    }

    .detail-item {
      background-color: #f5fdf5; /* Light green for detail items */
      border-radius: 0.5rem;
      padding: 1rem;
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
    }

    .detail-item label {
      font-weight: 500;
      color: #111827;
    }

    .shipment-id-text {
      font-family: monospace;
      font-weight: 600;
      color: #10b981;
    }

    .status-badge {
      display: inline-block;
      padding: 0.25rem 0.75rem;
      border-radius: 9999px;
      font-size: 0.75rem;
      font-weight: 500;
    }

    .route-visual {
      display: flex;
      align-items: center;
      gap: 1rem;
      margin-bottom: 1rem;
    }

    .route-point {
      position: relative;
      display: flex;
      align-items: center;
      gap: 0.5rem;
    }

    .point-icon {
      width: 12px;
      height: 12px;
      border-radius: 50%;
      display: inline-block;
      background-color: #10b981;
      position: relative;
      z-index: 1;
    }

    .point-info {
      background-color: #fbfefb; /* Very light green for point info */
      border-radius: 0.5rem;
      padding: 0.75rem;
      box-shadow: 0 2px 4px rgba(0, 0, 0, 0.1);
      position: relative;
      z-index: 0;
    }

    .point-label {
      font-weight: 500;
      color: #111827;
      font-size: 0.875rem;
    }

    .point-location {
      color: #6b7280;
      font-size: 0.875rem;
    }

    .route-line {
      height: 2px;
      background-color: #e5e7eb;
      flex: 1;
      position: relative;
      z-index: 0;
    }

    /* Environmental Metrics */
    .environmental-metrics {
      display: flex;
      gap: 1rem;
      flex-wrap: wrap;
    }

    .env-metric {
      background-color: #f5fdf5; /* Light green for env metrics */
      border-radius: 0.5rem;
      padding: 1rem;
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
      flex: 1;
      min-width: 150px;
    }

    .env-icon {
      width: 24px;
      height: 24px;
      display: flex;
      align-items: center;
      justify-content: center;
      border-radius: 0.5rem;
      font-size: 1.25rem;
    }

    .env-label {
      font-weight: 500;
      color: #111827;
      font-size: 0.875rem;
    }

    .env-description {
      color: #6b7280;
      font-size: 0.75rem;
    }

    /* Timeline Styles */
    .timeline {
      display: flex;
      flex-direction: column;
      gap: 1rem;
    }

    .timeline-item {
      display: flex;
      align-items: center;
      gap: 0.5rem;
    }

    .timeline-dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background-color: #10b981;
      position: relative;
      z-index: 1;
    }

    .timeline-content {
      background-color: #f5fdf5; /* Light green for timeline content */
      border-radius: 0.5rem;
      padding: 0.75rem;
      display: flex;
      flex-direction: column;
      gap: 0.25rem;
      flex: 1;
    }

    .timeline-title {
      font-weight: 500;
      color: #111827;
      font-size: 0.875rem;
    }

    .timeline-date {
      color: #6b7280;
      font-size: 0.75rem;
    }

    /* Action Buttons */
    .action-buttons {
      display: flex;
      gap: 1rem;
    }

    .action-btn {
      flex: 1;
      padding: 0.75rem;
      border-radius: 0.5rem;
      border: none;
      cursor: pointer;
      font-size: 0.875rem;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 0.5rem;
      transition: background-color 0.2s ease;
    }

    .action-btn.primary {
      background-color: #10b981;
      color: white;
    }

    .action-btn.secondary {
      background-color: #f3f4f6;
      color: #111827;
    }

    .action-btn:hover {
      background-color: #059669;
    }

    .action-btn.secondary:hover {
      background-color: #e5e7eb;
    }
  `]
})
export class ShipmentDataComponent implements OnInit {
  shipments: Shipment[] = [];
  filteredShipments: Shipment[] = [];
  currentFilter: string = 'All';
  loading: boolean = true;
  error: string | null = null;
  downloadingInvoice: string | null = null;
  selectedShipment: Shipment | null = null;
  showDetailsModal: boolean = false;
  statusCounts: {[key: string]: number} = {
    'All': 0,
    'Processing': 0,
    'In Transit': 0,
    'Delivered': 0
  };
  
  constructor(private shipmentService: ShipmentService) {}
  
  ngOnInit(): void {
    this.loadShipments();
  }

  loadShipments(): void {
    this.loading = true;
    this.error = null;
    
    console.log('🔍 [shipment-data] Loading shipments for current user...');
    
    // FIXED: Force user email from currentUser storage when logged in
    const storedUser = localStorage.getItem('currentUser');
    if (storedUser) {
      try {
        const user = JSON.parse(storedUser);
        if (user.email) {
          localStorage.setItem('user_email', user.email);
          console.log('🔧 [shipment-data] Force set user_email from login:', user.email);
        }
      } catch (e) {
        console.error('Error parsing stored user:', e);
      }
    }
    
    this.shipmentService.getAllShipments().subscribe({
      next: (shipments) => {
        console.log('✅ User-specific shipments loaded successfully:', shipments);
        console.log('📋 Shipment IDs received:', shipments.map(s => s.id));
        this.shipments = shipments;
        this.filteredShipments = shipments;
        this.updateStatusCounts();
        this.filterShipments(this.currentFilter);
        this.loading = false;
      },
      error: (error) => {
        console.error('❌ Error loading shipments:', error);
        this.error = error.message || 'Failed to load shipments. Please try again.';
        this.loading = false;
      }
    });
  }
  
  filterShipments(status: string): void {
    this.currentFilter = status;
    
    if (status === 'All') {
      this.filteredShipments = this.shipments;
    } else {
      this.filteredShipments = this.shipments.filter(shipment => shipment.status === status);
    }
    
    console.log(`Filtered shipments by status "${status}":`, this.filteredShipments.length);
  }
  
  updateStatusCounts(): void {
    // Reset counts
    this.statusCounts = {
      'All': this.shipments.length,
      'Processing': 0,
      'In Transit': 0,
      'Delivered': 0
    };
    
    // Count statuses
    this.shipments.forEach(shipment => {
      if (this.statusCounts[shipment.status] !== undefined) {
        this.statusCounts[shipment.status]++;
      }
    });

    console.log('Updated status counts:', this.statusCounts);
  }
  
  onSearch(event: Event): void {
    const searchTerm = (event.target as HTMLInputElement).value.toLowerCase();
    
    if (!searchTerm) {
      this.filterShipments(this.currentFilter);
      return;
    }
    
    this.filteredShipments = this.shipments.filter(shipment => {
      // First apply the current status filter
      const matchesStatus = this.currentFilter === 'All' || shipment.status === this.currentFilter;
      
      // Then apply the search filter
      const matchesSearch = 
        shipment.id.toLowerCase().includes(searchTerm) ||
        shipment.origin.toLowerCase().includes(searchTerm) ||
        shipment.destination.toLowerCase().includes(searchTerm) ||
        shipment.transportType.toLowerCase().includes(searchTerm);
      
      return matchesStatus && matchesSearch;
    });

    console.log(`Search results for "${searchTerm}":`, this.filteredShipments.length);
  }

  viewShipmentDetails(id: string): void {
    console.log(`Viewing details for shipment ${id}`);
    this.selectedShipment = this.shipments.find(shipment => shipment.id === id) || null;
    this.showDetailsModal = true;
  }
  
  closeDetailsModal(): void {
    this.showDetailsModal = false;
    this.selectedShipment = null;
  }
  
  downloadInvoice(id: string): void {
    console.log(`📄 Downloading invoice for shipment ${id}`);
    this.downloadingInvoice = id;
    
    this.shipmentService.downloadInvoice(id).subscribe({
      next: (blob: Blob) => {
        console.log('✅ Invoice downloaded successfully');
        
        // Create download link
        const url = window.URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `ECO-Route-Invoice-${id}.pdf`;
        
        // Trigger download
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        
        // Clean up
        window.URL.revokeObjectURL(url);
        this.downloadingInvoice = null;
        
        console.log('📄 Invoice download completed');
      },
      error: (error) => {
        console.error('❌ Error downloading invoice:', error);
        this.downloadingInvoice = null;
        
        // Show user-friendly error message
        if (error.status === 401) {
          alert('❌ Authentication required. Please log in again to download the invoice.');
        } else if (error.status === 404) {
          alert('❌ Invoice not found for this shipment.');
        } else {
          alert(`❌ Error downloading invoice: ${error.message || 'Unknown error occurred'}`);
        }
      }
    });
  }
  
  getScoreClass(score: number): string {
    if (score >= 90) return 'excellent';
    if (score >= 70) return 'good';
    return 'fair';
  }

  /**
   * Get current user email from various sources
   */
  private getCurrentUserEmail(): string | null {
    // Try multiple sources to find the current user's email
    
    // 1. Check user_email from localStorage (set during shipment booking)
    const userEmail = localStorage.getItem('user_email');
    if (userEmail) {
      console.log('✅ Found user_email in localStorage:', userEmail);
      return userEmail;
    }
    
    // 2. Check stored user data from authentication
    try {
      const currentUser = localStorage.getItem('currentUser') || localStorage.getItem('user');
      if (currentUser) {
        const userData = JSON.parse(currentUser);
        if (userData.email) {
          console.log('✅ Found user email from stored userData:', userData.email);
          return userData.email;
        }
      }
    } catch (error) {
      console.warn('Error parsing user data:', error);
    }
    
    // 3. Try to decode JWT token
    try {
      const token = localStorage.getItem('access_token') || localStorage.getItem('token');
      if (token) {
        const payload = JSON.parse(atob(token.split('.')[1]));
        if (payload.sub) {
          console.log('✅ Found user email from token:', payload.sub);
          // Store it for future use
          localStorage.setItem('user_email', payload.sub);
          return payload.sub;
        }
      }
    } catch (error) {
      console.warn('Error decoding token:', error);
    }
    
    console.warn('⚠️ Could not detect current user email');
    return null;
  }
  
  /**
   * Check if a shipment belongs to the current user
   */
  private isUserShipment(shipment: Shipment, userEmail: string): boolean {
    const userIdentifier = userEmail.split('@')[0].toLowerCase();
    const shipmentIdLower = shipment.id.toLowerCase();
    
    // Check various patterns that might indicate user ownership
    return shipmentIdLower.includes(userIdentifier) || 
           shipmentIdLower.includes('usr') ||
           shipmentIdLower.includes(userEmail.toLowerCase()) ||
           // Additional patterns for v@gmail.com -> look for 'v-' or similar
           shipmentIdLower.includes('v-') ||
           shipmentIdLower.includes('-v') ||
           // If it's a recent booking (today's date), assume it's theirs
           shipment.id.includes(new Date().toISOString().slice(0, 10).replace(/-/g, ''));
  }
}