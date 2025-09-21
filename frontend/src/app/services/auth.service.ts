import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { BehaviorSubject, Observable, of } from 'rxjs';
import { catchError, map, tap } from 'rxjs/operators';
import { Router } from '@angular/router';

interface User {
  email: string;
  name: string;
}

interface AuthResponse {
  access_token: string;
  user: User;
}

interface RegisterData {
  fullName: string;
  companyName: string;
  email: string;
  password: string;
}

@Injectable({
  providedIn: 'root'
})
export class AuthService {
  private apiUrl = 'http://localhost:8000/api'; // Update with your API URL
  private currentUserSubject: BehaviorSubject<User | null>;
  public currentUser$: Observable<User | null>;
  
  constructor(
    private http: HttpClient,
    private router: Router
  ) {
    // Check if we have a stored user in localStorage
    const storedUser = localStorage.getItem('currentUser');
    this.currentUserSubject = new BehaviorSubject<User | null>(
      storedUser ? JSON.parse(storedUser) : null
    );
    this.currentUser$ = this.currentUserSubject.asObservable();
  }

  // Get current user value without subscribing
  public get currentUserValue(): User | null {
    return this.currentUserSubject.value;
  }

  // Check if user is logged in
  public get isLoggedIn(): boolean {
    return !!this.currentUserValue && !!localStorage.getItem('token');
  }
  
  // Get API base URL
  public getApiUrl(): string {
    return this.apiUrl;
  }

  // Login method
  login(email: string, password: string): Observable<AuthResponse> {
    return this.http.post<any>(`${this.apiUrl}/login`, { email, password })
      .pipe(
        tap(response => {
          console.log('Login response:', response);
          // The backend returns 'token' not 'access_token'
          const token = response.token || response.access_token;
          if (token) {
            localStorage.setItem('token', token);
            localStorage.setItem('currentUser', JSON.stringify(response.user));
            // FIXED: Also store user_email separately for better user detection in shipment service
            localStorage.setItem('user_email', email);
            this.currentUserSubject.next(response.user);
          }
        }),
        catchError(error => {
          console.error('Login error:', error);
          throw error; // Throw error instead of returning empty response
        })
      );
  }

  // Register method
  register(userData: RegisterData): Observable<AuthResponse> {
    return this.http.post<AuthResponse>(`${this.apiUrl}/register`, {
      name: userData.fullName,
      company_name: userData.companyName,
      email: userData.email,
      password: userData.password,
      ConfirmPassword: userData.password  // Making sure this exactly matches what backend expects
    }).pipe(
      tap(response => {
        // Only store the token if needed - we typically redirect to login instead
        if (response && response.access_token) {
          console.log('Registration successful');
        }
      }),
      catchError(error => {
        console.error('Registration error:', error);
        // Throw the error so the component can handle it
        throw error;
      })
    );
  }

  // Logout method
  logout(): void {
    // Remove user from local storage but keep user_email for persistence
    localStorage.removeItem('currentUser');
    localStorage.removeItem('token');
    // FIXED: Don't remove user_email so system remembers the user on next login
    // localStorage.removeItem('user_email'); // Keep this for user persistence
    this.currentUserSubject.next(null);
    this.router.navigate(['/login']);
  }

  // Get JWT token for authenticated requests
  getToken(): string | null {
    return localStorage.getItem('token');
  }

  // Check if token is still valid
  checkToken(): Observable<boolean> {
    const token = this.getToken();
    if (!token) {
      return of(false);
    }

    // You could validate the token against your backend here
    return this.http.get<boolean>(`${this.apiUrl}/validate-token`)
      .pipe(
        catchError(() => of(false))
      );
  }
}
