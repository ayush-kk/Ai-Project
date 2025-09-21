import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';

interface Benefit {
  icon: string;
  title: string;
  description: string;
  bgColor: string;
}

@Component({
  selector: 'app-benefits',
  templateUrl: './benefits.component.html',
  styleUrls: ['./benefits.component.scss'],
  standalone: true,
  imports: [CommonModule]
})
export class BenefitsComponent {
  benefits: Benefit[] = [
    {
      icon: '🌱',
      title: 'Carbon Optimization',
      description: 'Reduce emissions by up to 40% with AI-powered route planning',
      bgColor: '#e8f5e9'
    },
    {
      icon: '⏱️',
      title: 'Real-time Updates',
      description: 'Track your shipment with live updates and notifications',
      bgColor: '#e3f2fd'
    },
    {
      icon: '💰',
      title: 'Cost Savings',
      description: 'Save up to 25% on shipping costs through optimized routing',
      bgColor: '#f3e5f5'
    }
  ];
}
