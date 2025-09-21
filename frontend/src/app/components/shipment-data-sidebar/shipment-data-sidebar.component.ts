import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { UserService, User } from '../../services/user.service';

@Component({
  selector: 'app-shipment-data-sidebar',
  standalone: true,
  imports: [CommonModule, RouterModule],
  template: `
    <div class="sidebar">
      <div class="logo">
        <div class="logo-icon">
          <img src="assets/images/logo.png" alt="EcoRoute AI">
        </div>
        <div class="logo-text">EcoRoute AI</div>
      </div>

      <div class="user-profile" *ngIf="user">
        <div class="avatar">{{ user.avatar }}</div>
        <div class="user-info">
          <div class="user-name">{{ user.name }}</div>
          <div class="user-role">{{ user.role }}</div>
        </div>
      </div>

      <nav class="navigation">
        <a routerLink="/" routerLinkActive="active" class="nav-item">
          <i class="nav-icon material-icons">home</i>
          <span>Home</span>
        </a>
        <a routerLink="/dashboard" routerLinkActive="active" class="nav-item">
          <i class="nav-icon material-icons">dashboard</i>
          <span>Dashboard</span>
        </a>
        <a routerLink="/shipment" routerLinkActive="active" class="nav-item">
          <i class="nav-icon material-icons">map</i>
          <span>Plan Shipment</span>
        </a>
        <a routerLink="/shipment-data" routerLinkActive="active" class="nav-item active">
          <i class="nav-icon material-icons">local_shipping</i>
          <span>My Shipments</span>
        </a>
        <a routerLink="/login" class="nav-item">
          <i class="nav-icon material-icons">logout</i>
          <span>Logout</span>
        </a>
      </nav>
    </div>
  `,
  styles: [`
    .sidebar {
      width: 250px;
      min-height: 100vh; /* Ensures full viewport height */
      height: auto; /* Allow it to grow beyond viewport if needed */
      background-color: #ffffff;
      border-right: 1px solid #e5e7eb;
      display: flex;
      flex-direction: column;
      padding: 1.5rem 0;
      position: fixed; /* Make it stick to the left side */
      top: 0;
      left: 0;
      z-index: 100;
    }

    .logo {
      display: flex;
      align-items: center;
      padding: 0 1.5rem;
      margin-bottom: 2rem;
    }

    .logo-icon {
      width: 32px;
      height: 32px;
      background-color: #10b981;
      border-radius: 8px;
      display: flex;
      align-items: center;
      justify-content: center;
    }

    .logo-icon img {
      width: 24px;
      height: 24px;
    }

    .logo-text {
      margin-left: 0.75rem;
      font-weight: 600;
      font-size: 1.25rem;
      color: #111827;
    }

    .user-profile {
      display: flex;
      align-items: center;
      padding: 1rem 1.5rem;
      margin-bottom: 1.5rem;
      border-bottom: 1px solid #e5e7eb;
    }

    .avatar {
      width: 42px;
      height: 42px;
      background-color: #10b981;
      color: white;
      border-radius: 50%;
      display: flex;
      align-items: center;
      justify-content: center;
      font-weight: 600;
      font-size: 1rem;
    }

    .user-info {
      margin-left: 0.75rem;
    }

    .user-name {
      font-weight: 600;
      font-size: 0.95rem;
      color: #111827;
    }

    .user-role {
      font-size: 0.8rem;
      color: #6b7280;
    }

    .navigation {
      display: flex;
      flex-direction: column;
      padding: 0 0.75rem;
      flex: 1; /* Takes up remaining space */
      min-height: 400px; /* Minimum height for navigation section */
    }

    .nav-item {
      display: flex;
      align-items: center;
      padding: 0.75rem;
      margin-bottom: 0.25rem;
      border-radius: 0.5rem;
      color: #4b5563;
      text-decoration: none;
      transition: all 0.2s ease;
    }

    .nav-item:hover {
      background-color: #f3f4f6;
    }

    .nav-item.active {
      background-color: #ecfdf5;
      color: #10b981;
    }

    .nav-icon {
      margin-right: 0.75rem;
      font-size: 1.25rem;
    }

    @media (max-width: 768px) {
      .sidebar {
        width: 70px;
        padding: 1rem 0;
      }

      .logo {
        justify-content: center;
        padding: 0;
      }

      .logo-text {
        display: none;
      }

      .user-profile {
        justify-content: center;
        padding: 0.75rem 0;
      }

      .user-info {
        display: none;
      }

      .nav-item span {
        display: none;
      }

      .nav-icon {
        margin-right: 0;
      }
    }
  `]
})
export class ShipmentDataSidebarComponent implements OnInit {
  user: User | null = null;

  constructor(private userService: UserService) { }

  ngOnInit(): void {
    this.userService.getCurrentUser().subscribe(user => {
      this.user = user;
    });
  }
}