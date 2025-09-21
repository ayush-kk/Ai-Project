import { Component, OnInit, OnDestroy } from '@angular/core';
import { AuthService } from '../../services/auth.service';
import { Subscription } from 'rxjs';

@Component({
  selector: 'app-user-profile',
  templateUrl: './user-profile.component.html',
  styleUrls: ['./user-profile.component.scss']
})
export class UserProfileComponent implements OnInit, OnDestroy {
  user = {
    name: 'User',
    role: 'Eco Champion',
    avatar: 'assets/avatar.png'
  };

  private userSubscription?: Subscription;

  constructor(private authService: AuthService) {}

  ngOnInit() {
    // Subscribe to current user observable
    this.userSubscription = this.authService.currentUser$.subscribe(currentUser => {
      if (currentUser) {
        this.user.name = currentUser.name || currentUser.email?.split('@')[0] || 'User';
        this.user.role = 'Eco Champion'; // Default role
      } else {
        // Fallback to default values if no user is logged in
        this.user.name = 'User';
        this.user.role = 'Eco Champion';
      }
    });
  }

  ngOnDestroy() {
    // Clean up subscription to prevent memory leaks
    if (this.userSubscription) {
      this.userSubscription.unsubscribe();
    }
  }

  // Get user initials for avatar
  getUserInitials(): string {
    if (this.user.name && this.user.name !== 'User') {
      return this.user.name
        .split(' ')
        .map(word => word.charAt(0))
        .join('')
        .toUpperCase()
        .slice(0, 2);
    }
    return 'EC'; // Default to "Eco Champion" initials
  }
}
