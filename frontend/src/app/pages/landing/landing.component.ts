import { Component, OnInit, inject, ElementRef, ViewChild, AfterViewInit } from '@angular/core';
import { RouterLink } from '@angular/router';
import { interval, take, finalize } from 'rxjs';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

@Component({
  selector: 'app-landing',
  standalone: true,
  imports: [RouterLink, CommonModule, FormsModule],
  templateUrl: './landing.component.html',
  styleUrl: './landing.component.css',
  host: {
    'class': 'landing-page'
  }
})
export class LandingComponent implements OnInit, AfterViewInit {
  // Counter properties
  carbonReductionCounter: number = 0;
  costSavingsCounter: number = 0;
  
  // Typewriter properties
  typewriterText1: string = '';
  typewriterText2: string = '';
  private fullText1: string = 'Optimize Routes';
  private fullText2: string = 'Reduce Carbon';
  
  // Contact form properties
  showThankYouMessage: boolean = false;
  
  @ViewChild('fadeInSection') fadeInSection!: ElementRef;
  
  constructor() {}
  
  ngOnInit() {
    // Start the typewriter effect
    this.startTypewriter();
    
    // Start the counters
    this.animateCounters();
  }
  
  ngAfterViewInit() {
    // Initialize intersection observer for fade-in effect
    this.setupIntersectionObserver();
  }
  
  onSubmitContactForm(event: Event) {
    event.preventDefault();
    
    // Show thank you message
    this.showThankYouMessage = true;
    
    // Reset form
    const form = event.target as HTMLFormElement;
    form.reset();
    
    // Hide thank you message after 5 seconds
    setTimeout(() => {
      this.showThankYouMessage = false;
    }, 5000);
  }

  private startTypewriter() {
    let i = 0;
    const speed = 100; // milliseconds
    
    // First line typewriter
    const typeFirstLine = () => {
      if (i < this.fullText1.length) {
        this.typewriterText1 += this.fullText1.charAt(i);
        i++;
        setTimeout(typeFirstLine, speed);
      } else {
        // When first line is complete, start second line
        i = 0;
        setTimeout(typeSecondLine, 300); // Small pause before starting second line
      }
    };
    
    // Second line typewriter
    const typeSecondLine = () => {
      if (i < this.fullText2.length) {
        this.typewriterText2 += this.fullText2.charAt(i);
        i++;
        setTimeout(typeSecondLine, speed);
      }
    };
    
    // Start typing the first line
    typeFirstLine();
  }
  
  private animateCounters() {
    // Carbon Reduction counter (0 to 45%)
    interval(50)
      .pipe(
        take(46), // 0 to 45
        finalize(() => this.carbonReductionCounter = 45)
      )
      .subscribe(val => {
        this.carbonReductionCounter = val;
      });
      
    // Cost Savings counter (0 to 30%)
    interval(70)
      .pipe(
        take(31), // 0 to 30
        finalize(() => this.costSavingsCounter = 30)
      )
      .subscribe(val => {
        this.costSavingsCounter = val;
      });
  }
  
  private setupIntersectionObserver() {
    const options = {
      root: null, // viewport
      rootMargin: '0px',
      threshold: 0.1 // trigger when 10% of the element is visible
    };
    
    const observer = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add('visible');
          // Once it's visible, we don't need to observe it anymore
          observer.unobserve(entry.target);
        }
      });
    }, options);
    
    // Get all elements with the fade-in-section class
    const fadeElements = document.querySelectorAll('.fade-in-section');
    fadeElements.forEach(element => {
      observer.observe(element);
    });
  }
}
