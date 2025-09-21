import { inject } from '@angular/core';
import { Router, CanActivateFn, ActivatedRouteSnapshot, RouterStateSnapshot } from '@angular/router';
import { AuthService } from '../services/auth.service';

export const authGuard: CanActivateFn = (
  route: ActivatedRouteSnapshot, 
  state: RouterStateSnapshot
) => {
  const router = inject(Router);
  const authService = inject(AuthService);
  
  if (authService.isLoggedIn) {
    return true;
  }
  
  // Store the attempted URL for redirecting after login
  const url = state.url;
  router.navigate(['/login'], { queryParams: { returnUrl: url } });
  return false;
};