import { Component } from '@angular/core';
import { FormBuilder, FormGroup, Validators, AbstractControl, ValidationErrors, ValidatorFn, ReactiveFormsModule } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { Router, RouterModule } from '@angular/router';
import { AuthService } from '../../services/auth.service';

export const passwordMatchValidator: ValidatorFn = (control: AbstractControl): ValidationErrors | null => {
  const password = control.get('password')?.value;
  const confirmPassword = control.get('confirmPassword')?.value;
  return password === confirmPassword ? null : { passwordMismatch: true };
};

@Component({
  selector: 'app-register',
  standalone: true,
  templateUrl: './register.component.html',
  styleUrls: ['./register.component.css'],
  imports: [CommonModule, ReactiveFormsModule, RouterModule]
})
export class RegisterComponent {
  registerForm: FormGroup;
  isSubmitting = false;
  registrationError = '';

  constructor(
    private fb: FormBuilder,
    private authService: AuthService,
    private router: Router
  ) {
    this.registerForm = this.fb.group(
      {
        fullName: ['', Validators.required],
        companyName: ['', Validators.required],
        email: ['', [Validators.required, Validators.email]],
        password: ['', [Validators.required, Validators.minLength(6)]],
        confirmPassword: ['', Validators.required],
        terms: [false, Validators.requiredTrue]
      },
      { validators: passwordMatchValidator }
    );
  }

  onSubmit() {
    if (this.registerForm.valid) {
      this.isSubmitting = true;
      this.registrationError = '';
      
      const userData = {
        fullName: this.registerForm.value.fullName,
        companyName: this.registerForm.value.companyName,
        email: this.registerForm.value.email,
        password: this.registerForm.value.password
      };
      
      this.authService.register(userData).subscribe({
        next: (response) => {
          if (response.access_token) {
            console.log('Registration successful');
            // Clear token and user data stored by the register method
            this.authService.logout();
            // Redirect to login page instead of dashboard
            this.router.navigate(['/login']);
          } else {
            this.registrationError = 'Registration failed. Please try again.';
          }
          this.isSubmitting = false;
        },
        error: (error) => {
          console.error('Registration error:', error);
          
          // Extract specific error message if available
          if (error.error && error.error.detail) {
            this.registrationError = error.error.detail;
          } else if (error.status === 400) {
            this.registrationError = 'Registration failed. Email may already be in use or passwords do not match.';
          } else if (error.status === 0) {
            this.registrationError = 'Unable to connect to server. Please check your internet connection.';
          } else {
            this.registrationError = 'An error occurred during registration. Please try again.';
          }
          
          this.isSubmitting = false;
        }
      });
    } else {
      this.registerForm.markAllAsTouched();
    }
  }
}
