import { Injectable } from '@angular/core';
import { Observable, of, BehaviorSubject } from 'rxjs';
import { map } from 'rxjs/operators';

export interface User {
  name: string;
  role: string;
  avatar: string;
  email?: string;
}

@Injectable({
  providedIn: 'root'
})
export class UserService {
  private userSubject = new BehaviorSubject<User | null>(null);

  constructor() { 
    this.loadCurrentUser();
  }

  private loadCurrentUser(): void {
    try {
      // Try to get user data from localStorage (stored during login)
      const storedUser = localStorage.getItem('currentUser');
      
      if (storedUser) {
        const userData = JSON.parse(storedUser);
        const user: User = {
          name: userData.name || 'User',
          role: userData.role || 'Eco Champion',
          avatar: this.generateAvatar(userData.name || 'User'),
          email: userData.email
        };
        this.userSubject.next(user);
      } else {
        // Fallback to default user if no stored data
        const defaultUser: User = {
          name: 'Demo User',
          role: 'Eco Champion',
          avatar: 'DU'
        };
        this.userSubject.next(defaultUser);
      }
    } catch (error) {
      console.error('Error loading user data:', error);
      // Fallback to default user on error
      const fallbackUser: User = {
        name: 'Demo User',
        role: 'Eco Champion',
        avatar: 'DU'
      };
      this.userSubject.next(fallbackUser);
    }
  }

  private generateAvatar(name: string): string {
    if (!name || name.trim() === '') return 'DU';
    
    const nameParts = name.trim().split(' ');
    if (nameParts.length >= 2) {
      // Use first letter of first and last name
      return (nameParts[0].charAt(0) + nameParts[nameParts.length - 1].charAt(0)).toUpperCase();
    } else {
      // Use first two letters of the name
      return name.substring(0, 2).toUpperCase();
    }
  }

  getCurrentUser(): Observable<User> {
    return this.userSubject.asObservable().pipe(
      map(user => user || {
        name: 'Demo User',
        role: 'Eco Champion',
        avatar: 'DU'
      })
    );
  }

  // Method to update user data (called after login)
  updateUser(userData: any): void {
    const user: User = {
      name: userData.name || 'User',
      role: userData.role || 'Eco Champion',
      avatar: this.generateAvatar(userData.name || 'User'),
      email: userData.email
    };
    this.userSubject.next(user);
  }

  // Method to clear user data (called on logout)
  clearUser(): void {
    this.userSubject.next(null);
  }
}