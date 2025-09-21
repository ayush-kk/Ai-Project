import { ComponentFixture, TestBed } from '@angular/core/testing';

import { PageShipmentComponent } from './page-shipment.component';

describe('PageShipmentComponent', () => {
  let component: PageShipmentComponent;
  let fixture: ComponentFixture<PageShipmentComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PageShipmentComponent]
    })
    .compileComponents();

    fixture = TestBed.createComponent(PageShipmentComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
