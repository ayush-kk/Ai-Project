import { inject } from '@angular/core';
import { CanDeactivateFn } from '@angular/router';
import { AguiVisualizationComponent } from '../pages/agui-visualization/agui-visualization.component';

// This guard prevents automatic navigation away from the AGUI visualization page
// It will only allow navigation if the user explicitly clicked the "View Results" button
export const aguiVisualizationGuard: CanDeactivateFn<AguiVisualizationComponent> = (
  component: AguiVisualizationComponent
) => {
  // Get the flag from session storage that indicates if navigation is allowed
  const manualNavigationAllowed = sessionStorage.getItem('manualAguiNavigation') === 'true';
  
  // If the flag is set, navigation is allowed, so remove the flag and return true
  if (manualNavigationAllowed) {
    sessionStorage.removeItem('manualAguiNavigation');
    return true;
  }
  
  // If status is 'initializing' or 'processing', don't allow navigation
  if (component.state.overallStatus === 'initializing' || 
      component.state.overallStatus === 'processing') {
    console.log('Preventing navigation away from AGUI visualization - process still running');
    return false;
  }
  
  // If status is 'completed', allow navigation only if explicitly triggered by the user
  if (component.state.overallStatus === 'completed') {
    // The user must have clicked the "View Results" button, which sets this flag
    console.log('AGUI visualization completed but preventing automatic navigation - user must click button');
    return false;
  }
  
  // If status is 'failed', allow navigation
  return component.state.overallStatus === 'failed';
};